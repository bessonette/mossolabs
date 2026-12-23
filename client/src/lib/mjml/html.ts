/**
 * Reading compiled HTML without a DOM (this runs in the browser and in the Node render):
 * the email without its <html>, <head> and <body> tags, its plain-text version, and the links
 * and images it holds. The tokenizer is tolerant and never throws; it is for reading what
 * MJML produced, not for sanitising anything. The HTML stays untrusted.
 */

export type HtmlToken =
  | { type: 'open'; tag: string; attrs: Record<string, string>; selfClosing: boolean }
  | { type: 'close'; tag: string }
  | { type: 'text'; text: string }
  | { type: 'comment'; text: string }

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', reg: '®', trade: '™',
  mdash: '—', ndash: '–', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•',
  middot: '·', euro: '€', pound: '£', yen: '¥', cent: '¢', deg: '°', laquo: '«', raquo: '»',
  times: '×', rarr: '→', larr: '←', zwnj: '\u200c', zwj: '\u200d', shy: '\u00ad',
}

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (whole, body: string) => {
    if (body[0] !== '#') return ENTITIES[body] ?? ENTITIES[body.toLowerCase()] ?? whole
    const code = body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10)
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
  })
}

/** Elements whose inside is text, never tags. */
const RAW_TEXT = new Set(['script', 'style', 'title', 'textarea'])
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
const TAG_NAME = /[a-zA-Z][a-zA-Z0-9:-]*/y
const ATTR = /\s*([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/y

export function tokenizeHtml(html: string): HtmlToken[] {
  const tokens: HtmlToken[] = []
  let i = 0
  const text = (to: number) => {
    if (to > i) tokens.push({ type: 'text', text: decodeEntities(html.slice(i, to)) })
  }
  while (i < html.length) {
    const lt = html.indexOf('<', i)
    if (lt === -1) break
    if (html.startsWith('<!--', lt)) {
      text(lt)
      const end = html.indexOf('-->', lt + 4)
      tokens.push({ type: 'comment', text: html.slice(lt + 4, end === -1 ? html.length : end) })
      i = end === -1 ? html.length : end + 3
      continue
    }
    if (html[lt + 1] === '!' || html[lt + 1] === '?') {
      // A doctype, or what is left of a conditional comment (<![endif]>).
      text(lt)
      const end = html.indexOf('>', lt)
      i = end === -1 ? html.length : end + 1
      continue
    }
    const closing = html[lt + 1] === '/'
    TAG_NAME.lastIndex = lt + (closing ? 2 : 1)
    const name = TAG_NAME.exec(html)
    if (!name) {
      // A bare "<" in text.
      text(lt + 1)
      i = lt + 1
      continue
    }
    text(lt)
    const tag = name[0].toLowerCase()
    let at = TAG_NAME.lastIndex
    if (closing) {
      const end = html.indexOf('>', at)
      tokens.push({ type: 'close', tag })
      i = end === -1 ? html.length : end + 1
      continue
    }
    const attrs: Record<string, string> = {}
    for (;;) {
      ATTR.lastIndex = at
      const m = ATTR.exec(html)
      if (!m) break
      at = ATTR.lastIndex
      const key = m[1].toLowerCase()
      if (!(key in attrs)) attrs[key] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '')
    }
    const end = html.indexOf('>', at)
    const selfClosing = VOID.has(tag) || (end !== -1 && html[end - 1] === '/')
    tokens.push({ type: 'open', tag, attrs, selfClosing })
    i = end === -1 ? html.length : end + 1
    if (RAW_TEXT.has(tag) && !selfClosing) {
      const close = html.toLowerCase().indexOf(`</${tag}`, i)
      const stop = close === -1 ? html.length : close
      if (stop > i) tokens.push({ type: 'text', text: tag === 'title' ? decodeEntities(html.slice(i, stop)) : html.slice(i, stop) })
      i = stop
    }
  }
  text(html.length)
  return tokens
}

/** Hidden from a reader: the preheader's filler, anything `display:none`. */
const hidden = (attrs: Record<string, string>) => /display\s*:\s*none|mso-hide\s*:\s*all/i.test(attrs.style ?? '') || 'hidden' in attrs
const SKIPPED = new Set(['head', 'script', 'style', 'title', 'noscript', 'template'])

/**
 * The tokens a reader sees, with the element stack kept for the caller: nothing from the
 * head, from scripts and styles, from hidden elements or from comments (which is where the
 * Outlook-only markup lives).
 */
function* visible(html: string): Generator<{ token: Exclude<HtmlToken, { type: 'comment' }>; depth: number }> {
  const stack: string[] = []
  let skipFrom = -1
  for (const token of tokenizeHtml(html)) {
    if (token.type === 'comment') continue
    if (token.type === 'open') {
      const skip = skipFrom === -1 && (SKIPPED.has(token.tag) || hidden(token.attrs))
      if (!token.selfClosing) {
        stack.push(token.tag)
        if (skip) skipFrom = stack.length
      }
      if (skipFrom === -1 && !skip) yield { token, depth: stack.length }
    } else if (token.type === 'close') {
      const at = stack.lastIndexOf(token.tag)
      if (at === -1) continue
      const wasSkipping = skipFrom !== -1
      stack.length = at
      if (wasSkipping && stack.length < skipFrom) skipFrom = -1
      else if (!wasSkipping) yield { token, depth: stack.length }
    } else if (skipFrom === -1) {
      yield { token, depth: stack.length }
    }
  }
}

// ---- Without <html>, <head> and <body> -----------------------------------------------------

const HEAD_PART = /<!--\[if[^\]]*\]><!-->[\s\S]*?<!--<!\[endif\]-->|<!--\[if[^\]]*\]>[\s\S]*?<!\[endif\]-->|<style\b[^>]*>[\s\S]*?<\/style>/gi

/**
 * The email for a provider that takes custom HTML but owns the page around it: no doctype,
 * <html>, <head> or <body>. What the head held that the email cannot do without comes along
 * in front: its <style> blocks (responsive rules, the classes MJML relies on) and web font
 * links, each still inside its Outlook conditional. The title, meta tags and Office settings
 * are dropped; they belong to the page the provider writes.
 */
export function htmlFragment(html: string): string {
  const head = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(html)?.[1] ?? ''
  const styles = [...head.matchAll(HEAD_PART)].map((m) => m[0]).filter((part) => /<style\b|<link\b/i.test(part))
  const body = /<body\b[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? (head || /<html\b/i.test(html) ? '' : html)
  return [...styles, body.trim()].filter(Boolean).join('\n') + '\n'
}

// ---- Links and images ----------------------------------------------------------------------

export type HtmlLink = {
  /** As written (entities decoded); null when the <a> has no href at all. */
  href: string | null
  /** The text a reader clicks: the link's text, or the alt text of the image inside it. */
  text: string
  /** The link wraps an image. */
  image: boolean
}

const squash = (s: string) => s.replace(/(?:\s|\u00a0|\u200c|\u200d|\u00ad)+/g, ' ').trim()

/** Every link a reader can click, in document order. */
export function extractLinks(html: string): HtmlLink[] {
  const links: HtmlLink[] = []
  const open: { link: HtmlLink; depth: number; parts: string[] }[] = []
  for (const { token, depth } of visible(html)) {
    if (token.type === 'open' && token.tag === 'a') {
      const link: HtmlLink = { href: 'href' in token.attrs ? token.attrs.href.trim() : null, text: '', image: false }
      links.push(link)
      if (!token.selfClosing) open.push({ link, depth, parts: [] })
    } else if (token.type === 'open' && token.tag === 'img') {
      for (const o of open) {
        o.link.image = true
        if (token.attrs.alt) o.parts.push(token.attrs.alt)
      }
    } else if (token.type === 'text') {
      for (const o of open) o.parts.push(token.text)
    } else if (token.type === 'close') {
      while (open.length && open[open.length - 1].depth > depth) {
        const done = open.pop()!
        done.link.text = squash(done.parts.join(' '))
      }
    }
  }
  for (const o of open) o.link.text = squash(o.parts.join(' '))
  return links
}

export type HtmlImage = { src: string; /** Null: the attribute is missing. */ alt: string | null; width: string | null }

export function extractImages(html: string): HtmlImage[] {
  const images: HtmlImage[] = []
  for (const { token } of visible(html)) {
    if (token.type !== 'open' || token.tag !== 'img') continue
    images.push({ src: (token.attrs.src ?? '').trim(), alt: 'alt' in token.attrs ? token.attrs.alt : null, width: token.attrs.width ?? null })
  }
  return images
}

// ---- Plain text ----------------------------------------------------------------------------

const RULE = '-'.repeat(60)
/** A blank line around these; a line break around those. */
const PARAGRAPH = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'blockquote', 'pre', 'table', 'hr'])
const LINE = new Set(['div', 'tr', 'li', 'section', 'article', 'header', 'footer', 'address', 'dt', 'dd', 'caption', 'center'])
const HEADING = /^h[1-6]$/

/** A link's address is worth printing after its text unless the text already is the address. */
const sameAddress = (text: string, href: string) => {
  const bare = (s: string) => s.trim().toLowerCase().replace(/^(?:mailto:|tel:|https?:\/\/)/, '').replace(/\/$/, '')
  return bare(text) === bare(href)
}

/**
 * The email as plain text, for the text part of a send. Laid out the way Mailchimp's
 * converter does it: headings as `** Heading` over a rule, a link as `text (address)`, list
 * items as `* item`, an image as its alt text, and a blank line between paragraphs.
 */
export function htmlToText(html: string): string {
  let out = ''
  let pending = 0
  let pre = 0
  const links: { href: string; depth: number; from: number }[] = []
  const lists: { ordered: boolean; n: number }[] = []

  const brk = (n: number) => {
    if (out) pending = Math.max(pending, n)
  }
  const write = (raw: string) => {
    let s = pre ? raw : raw.replace(/(?:\s|\u00a0|\u200c|\u200d|\u00ad)+/g, ' ')
    if (!pre && (pending || !out || /[ \n]$/.test(out))) s = s.replace(/^ +/, '')
    if (!s) return
    out += '\n'.repeat(pending) + s
    pending = 0
  }
  const closeLink = () => {
    const link = links.pop()!
    const text = out.slice(link.from).trim()
    const href = link.href.replace(/^mailto:/i, '')
    if (!href || href === '#' || /^javascript:/i.test(href)) return
    if (!text) write(href)
    else if (!sameAddress(text, link.href)) {
      out = out.replace(/ +$/, '')
      write(` (${href})`)
    }
  }

  for (const { token, depth } of visible(html)) {
    if (token.type === 'text') {
      write(token.text)
      continue
    }
    const { tag } = token
    if (token.type === 'open') {
      if (tag === 'br') pending = out ? Math.min(pending + 1, 2) : 0
      else if (tag === 'hr') {
        brk(2)
        write(RULE)
        brk(2)
      } else if (tag === 'img') {
        if (token.attrs.alt?.trim()) write(token.attrs.alt)
      } else if (tag === 'a') {
        if (!token.selfClosing) links.push({ href: (token.attrs.href ?? '').trim(), depth, from: out.length + pending })
      } else if (tag === 'li') {
        brk(1)
        const list = lists[lists.length - 1]
        const mark = list?.ordered ? `${++list.n}. ` : '* '
        out += '\n'.repeat(pending) + '  '.repeat(Math.max(0, lists.length - 1)) + mark
        pending = 0
      } else if (tag === 'td' || tag === 'th') {
        if (out && !pending && !/[ \n]$/.test(out)) out += ' '
      } else {
        if (tag === 'ul' || tag === 'ol') {
          // A list inside a list item starts on the next line, not after a blank one.
          brk(lists.length ? 1 : 2)
          lists.push({ ordered: tag === 'ol', n: 0 })
        } else if (PARAGRAPH.has(tag)) brk(2)
        else if (LINE.has(tag)) brk(1)
        if (tag === 'pre') pre++
        if (HEADING.test(tag)) {
          out += '\n'.repeat(pending) + '** '
          pending = 0
        }
      }
      continue
    }
    while (links.length && links[links.length - 1].depth > depth) closeLink()
    if (HEADING.test(tag)) {
      out = out.replace(/ +$/, '')
      pending = 1
      write(RULE)
      brk(2)
    } else if (tag === 'ul' || tag === 'ol') {
      lists.pop()
      brk(lists.length ? 1 : 2)
    } else if (PARAGRAPH.has(tag)) brk(2)
    else if (LINE.has(tag)) brk(1)
    if (tag === 'pre') pre = Math.max(0, pre - 1)
  }
  while (links.length) closeLink()

  return out
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim() + '\n'
}

// ---- Sample data ---------------------------------------------------------------------------

/** What an ESP tag shows as in the preview: `{tag: "{{ first_name }}", value: "Ada"}`. */
export type PreviewDatum = { tag: string; value: string }

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** `{{first_name}}` also finds `{{ first_name }}`: spaces around a tag's punctuation do not count. */
function tagPattern(tag: string): RegExp | null {
  const parts = tag.trim().match(/[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu)
  return parts ? new RegExp(parts.map(escapeRegExp).join('\\s*'), 'g') : null
}

/**
 * The compiled HTML with each tag replaced by its sample value, for looking at only: the
 * saved email and every export keep the tags, which the ESP fills in when it sends.
 */
export function applyPreviewData(html: string, data: readonly PreviewDatum[] | null | undefined): string {
  let out = html
  // Longest first, so `{{ first_name }}` is not eaten by a shorter tag inside it.
  for (const { tag, value } of [...(data ?? [])].sort((a, b) => b.tag.length - a.tag.length)) {
    const pattern = tagPattern(tag)
    if (pattern) out = out.replace(pattern, () => escapeHtml(value))
  }
  return out
}

/** The ESP tags a text holds, each once: `{{ name }}`, `*|NAME|*`, `%%name%%`. Block tags ({{#if}}, {{/if}}) are not values. */
export function detectTags(text: string): string[] {
  const found = text.match(/\{\{\s*[^{}#/^!>\s][^{}]{0,80}\}\}|\*\|[A-Za-z0-9_:]{1,60}\|\*|%%[A-Za-z0-9_]{1,60}%%/g) ?? []
  return [...new Set(found.filter((t) => !/^\{\{\s*else\b/.test(t)))]
}
