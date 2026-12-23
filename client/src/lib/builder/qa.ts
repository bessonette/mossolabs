import { extractImages, extractLinks, htmlToText, tagUrl, type EmailVariable, type HtmlImage, type Utm } from '@/lib/mjml'
import { plural } from '@/lib/format'

/**
 * The QA view's reading of a compiled email: a short list of checks, every link grouped by
 * where it goes, the images, and the plain-text version. Pure: the HTML in, the report out.
 */

export type LinkFlag = 'missing' | 'unresolved' | 'scheme' | 'space' | 'insecure' | 'placeholder'

export const LINK_FLAG_LABELS: Record<LinkFlag, string> = {
  missing: 'No destination',
  unresolved: 'Not resolved',
  scheme: 'No https://',
  space: 'Has a space',
  insecure: 'http://',
  placeholder: 'Placeholder',
}

/** A link that goes nowhere, or not where it says: these fail the check; the rest are worth a look. */
const BROKEN: ReadonlySet<LinkFlag> = new Set<LinkFlag>(['missing', 'unresolved', 'scheme', 'space'])
export const isBroken = (flags: readonly LinkFlag[]) => flags.some((f) => BROKEN.has(f))

/** An ESP writes the address when it sends: `{{ url }}`, `*|UNSUB|*`, `[unsubscribe]`, `%%view%%`, `<%= url %>`. */
const MERGE_TAG = /\{\{|\{%|\*\||%%|<%|^\[[^\]]+\]$|^\{[^}]+\}$/
const PLACEHOLDER_HOST = /^https?:\/\/(?:[^/?#]*\.)?(?:example\.(?:com|org|net)|[^/?#]*\.(?:example|test|invalid)|localhost(?::\d+)?|127\.0\.0\.1(?::\d+)?)(?:[/?#]|$)/i

export function linkFlags(href: string | null): LinkFlag[] {
  const h = href?.trim() ?? ''
  if (!h || h === '#') return ['missing']
  if (/var\(\s*--|^asset:/.test(h)) return ['unresolved']
  if (MERGE_TAG.test(h)) return []
  const flags: LinkFlag[] = []
  if (/\s/.test(h)) flags.push('space')
  if (!/^(?:https?:|mailto:|tel:|sms:|#)/i.test(h)) flags.push('scheme')
  if (/^http:/i.test(h)) flags.push('insecure')
  if (PLACEHOLDER_HOST.test(h)) flags.push('placeholder')
  return flags
}

export type QaLink = {
  /** Null: an <a> without an href. */
  href: string | null
  /** What a reader clicks, once per place the link is used. */
  uses: { text: string; image: boolean }[]
  flags: LinkFlag[]
  /** The email variable this address comes from, when its value is exactly this. */
  variable?: string
}

/** Something in the copy that looks unfinished. */
export type CopyFinding = { kind: 'placeholder' | 'repeat'; found: string; line: number }

const PLACEHOLDERS: RegExp[] = [
  /lorem ipsum|dolor sit amet/gi,
  /\b(?:TODO|TBD|TBC|FIXME|XXX+)\b/g,
  /\bplaceholder\b/gi,
  /\[\s*(?:insert|add|your|link|url|name|date|tbd)\b[^\]]*\]/gi,
  // What a new template starts with (lib/mjml/starters.ts).
  /\bA headline\b|\bCall to action\b|Write the email here\./g,
]
/** The same word twice in a row, on one line: "the the". */
const REPEAT = /(?<![\p{L}\p{N}'’-])([\p{L}’']{2,})[ \t]+\1(?![\p{L}\p{N}'’-])/giu
/** Said twice on purpose often enough to leave alone. */
const FINE_TWICE = new Set(['that', 'had', 'very', 'so', 'no', 'bye', 'ha', 'now', 'there'])

/** Placeholder text and doubled words in the text version, in reading order. */
export function copyFindings(text: string): CopyFinding[] {
  const out: (CopyFinding & { at: number })[] = []
  text.split('\n').forEach((raw, i) => {
    // An address is not copy.
    const line = raw.replace(/\((?:https?:|mailto:)[^)]*\)|https?:\/\/\S+/gi, (m) => ' '.repeat(m.length))
    for (const pattern of PLACEHOLDERS) {
      for (const m of line.matchAll(pattern)) out.push({ kind: 'placeholder', found: m[0], line: i + 1, at: m.index })
    }
    for (const m of line.matchAll(REPEAT)) {
      if (!FINE_TWICE.has(m[1].toLowerCase())) out.push({ kind: 'repeat', found: m[0], line: i + 1, at: m.index })
    }
  })
  return out.sort((a, b) => a.line - b.line || a.at - b.at).map(({ kind, found, line }) => ({ kind, found, line }))
}

/** The addresses worth asking a server about: on the web, whole, and not written by an ESP at send time. */
export const checkableUrls = (links: readonly QaLink[]): string[] =>
  links.flatMap((l) => (l.href && /^https?:\/\/\S+$/i.test(l.href) && !MERGE_TAG.test(l.href) && !l.flags.includes('unresolved') ? [l.href] : []))

export type QaLevel = 'ok' | 'warn' | 'error'
export type QaCheck = { id: string; level: QaLevel; title: string; detail?: string }

export type QaReport = {
  checks: QaCheck[]
  /** Grouped by address, in the order they first appear. */
  links: QaLink[]
  linkCount: number
  images: HtmlImage[]
  text: string
  /** Placeholder text and doubled words in it. */
  copy: CopyFinding[]
  /** Size of the HTML as sent (UTF-8). */
  bytes: number
}

export type QaInput = {
  /** The compiled email, as exported. */
  html: string
  subject?: string | null
  preheader?: string | null
  variables?: readonly EmailVariable[]
  /** The email's campaign tracking: a variable's address is recognised with it added. */
  utm?: Utm | null
  /** Assembly warnings plus MJML issues. */
  issues?: number
  /** Its images carry the preview band (no image host is set). */
  banded?: boolean
}

/** Gmail clips a message whose HTML is larger than this. */
export const GMAIL_CLIP_BYTES = 102 * 1024
export const SUBJECT_MAX = 60
export const PREHEADER_MAX = 130

export const fmtKb = (bytes: number) => `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`

const byteLength = (s: string) => new TextEncoder().encode(s).length

export function qaReport({ html, subject, preheader, variables = [], utm, issues = 0, banded = false }: QaInput): QaReport {
  const found = extractLinks(html)
  const byValue = new Map(variables.filter((v) => v.value.trim()).map((v) => [tagUrl(v.value.trim(), utm), v.name]))
  const groups = new Map<string, QaLink>()
  for (const link of found) {
    const key = link.href ?? '\u0000'
    const group = groups.get(key) ?? { href: link.href, uses: [], flags: linkFlags(link.href), variable: link.href ? byValue.get(link.href) : undefined }
    group.uses.push({ text: link.text, image: link.image })
    groups.set(key, group)
  }
  const links = [...groups.values()]
  const images = extractImages(html)
  const text = html ? htmlToText(html) : ''
  const bytes = byteLength(html)

  const checks: QaCheck[] = []
  const add = (id: string, level: QaLevel, title: string, detail?: string) => checks.push({ id, level, title, detail })

  if (issues) add('issues', 'error', `${plural(issues, 'issue')} to fix`, 'They are listed under the editor, each with its line.')
  else add('issues', 'ok', 'No assembly or MJML issues')

  const s = subject?.trim() ?? ''
  if (!s) add('subject', 'warn', 'No subject', 'Set it under Details.')
  else if (s.length > SUBJECT_MAX) add('subject', 'warn', `The subject is ${s.length} characters`, `Many inboxes cut it at about ${SUBJECT_MAX}.`)
  else add('subject', 'ok', `Subject: ${plural(s.length, 'character')}`)

  const p = preheader?.trim() ?? ''
  if (!p) add('preheader', 'warn', 'No preheader', 'Inboxes show the first words of the email instead. Set it under Details.')
  else if (p.length > PREHEADER_MAX) add('preheader', 'warn', `The preheader is ${p.length} characters`, `Inboxes show ${PREHEADER_MAX} at most, often fewer.`)
  else add('preheader', 'ok', `Preheader: ${plural(p.length, 'character')}`)

  if (bytes > GMAIL_CLIP_BYTES) add('size', 'error', `The HTML is ${fmtKb(bytes)}`, `Gmail clips an email over ${fmtKb(GMAIL_CLIP_BYTES)} and hides the rest behind a link.`)
  else if (bytes > GMAIL_CLIP_BYTES * 0.9) add('size', 'warn', `The HTML is ${fmtKb(bytes)}`, `Gmail clips at ${fmtKb(GMAIL_CLIP_BYTES)}. An ESP's tracking adds to it.`)
  else add('size', 'ok', `The HTML is ${fmtKb(bytes)}`, `Gmail clips at ${fmtKb(GMAIL_CLIP_BYTES)}.`)

  const count = (list: QaLink[]) => list.reduce((n, l) => n + l.uses.length, 0)
  const broken = links.filter((l) => isBroken(l.flags))
  const doubtful = links.filter((l) => l.flags.length > 0 && !isBroken(l.flags))
  if (!found.length) add('links', 'warn', 'No links')
  else if (broken.length) add('links', 'error', `${plural(count(broken), 'link')} of ${found.length} ${count(broken) === 1 ? 'goes' : 'go'} nowhere`, 'An empty, unresolved or malformed address. See Links.')
  else if (doubtful.length) add('links', 'warn', `${plural(count(doubtful), 'link')} of ${found.length} to check`, 'A placeholder or http:// address. See Links.')
  else add('links', 'ok', `${plural(found.length, 'link')}, ${plural(links.length, 'address', 'addresses')}`)

  const noAlt = images.filter((i) => !i.alt?.trim()).length
  if (noAlt) add('alt', 'warn', `${noAlt} of ${plural(images.length, 'image')} ${noAlt === 1 ? 'has' : 'have'} no alt text`, 'With images off, and to a screen reader, they are blank. Leave it empty only for decoration.')
  else if (images.length) add('alt', 'ok', `${plural(images.length, 'image')}, all with alt text`)

  if (banded) add('banded', 'warn', 'Images carry the preview band', 'Set the client’s image host and exports point there instead.')

  const unsubscribe = /unsub|opt[-_ ]?out|preferences/i
  if (found.length && !found.some((l) => unsubscribe.test(l.href ?? '') || unsubscribe.test(l.text))) {
    add('unsubscribe', 'warn', 'No unsubscribe link found', 'Most providers refuse to send without one. It is usually a merge tag.')
  }

  const copy = copyFindings(text)
  if (copy.length) {
    const shown = copy.slice(0, 4).map((f) => `“${f.found}” on line ${f.line}`).join(', ')
    add('copy', 'warn', `${plural(copy.length, 'thing')} to check in the copy`, `${shown}${copy.length > 4 ? ', …' : ''} of the text version: placeholder text or a doubled word.`)
  } else if (text.trim()) add('copy', 'ok', 'No placeholder text or doubled words')

  return { checks, links, linkCount: found.length, images, text, copy, bytes }
}
