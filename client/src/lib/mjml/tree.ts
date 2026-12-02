/**
 * MJML source <-> a tree, for the visual builder. The source text stays the document: the
 * tree only says where things are, and every edit below is a small splice of that text.
 * Nothing is ever re-serialised, so formatting, comments and anything this parser does not
 * understand (ESP conditionals, stray text, broken markup) survive untouched.
 *
 * The parser is tolerant on purpose. It never throws; what it cannot place becomes a `raw`
 * node, which the builder shows as an opaque item that can be moved or deleted, not edited.
 */

export type Attr = {
  name: string
  value: string
  /** Range of the whole `name="value"`. */
  start: number
  end: number
  /** Range of the value, inside its quotes. */
  valueStart: number
  valueEnd: number
}

export type ElementNode = {
  kind: 'element'
  tag: string
  /** Position among its parent's children, as indexes from the root: [0, 2, 1]. */
  path: number[]
  /** Range of everything, `<tag …>` to `</tag>` (or `/>`). */
  start: number
  end: number
  /** End of the opening tag (just after `>`). */
  openEnd: number
  /** Start of `</tag>`; equals `end` when self-closing or never closed. */
  closeStart: number
  selfClosing: boolean
  attrs: Attr[]
  children: TreeNode[]
  /** For tags whose inside is HTML or text (mj-text, mj-button, …): its range. */
  content?: { start: number; end: number }
}

export type RawNode = {
  kind: 'raw'
  /** `comment` or `text` (anything else between elements, e.g. `{{#if vip}}`). */
  what: 'comment' | 'text'
  path: number[]
  start: number
  end: number
}

export type TreeNode = ElementNode | RawNode

/** Tags whose content MJML passes through as HTML: never parsed for children. */
export const CONTENT_TAGS = new Set([
  'mj-text', 'mj-button', 'mj-raw', 'mj-table', 'mj-style', 'mj-title', 'mj-preview',
  'mj-navbar-link', 'mj-accordion-title', 'mj-accordion-text', 'mj-social-element', 'mj-html-attribute',
])

const NAME = /[A-Za-z][A-Za-z0-9:_-]*/y
const WS = /\s*/y

function readAttrs(src: string, from: number): { attrs: Attr[]; end: number; selfClosing: boolean } {
  const attrs: Attr[] = []
  let i = from
  for (;;) {
    WS.lastIndex = i
    WS.exec(src)
    i = WS.lastIndex
    if (i >= src.length) return { attrs, end: src.length, selfClosing: false }
    if (src[i] === '>') return { attrs, end: i + 1, selfClosing: false }
    if (src[i] === '/' && src[i + 1] === '>') return { attrs, end: i + 2, selfClosing: true }
    NAME.lastIndex = i
    const m = NAME.exec(src)
    if (!m) { i++; continue } // junk inside a tag: skip a character and carry on
    const start = i
    i = NAME.lastIndex
    let j = i
    while (/\s/.test(src[j] ?? '')) j++
    if (src[j] !== '=') { attrs.push({ name: m[0], value: '', start, end: i, valueStart: i, valueEnd: i }); continue }
    j++
    while (/\s/.test(src[j] ?? '')) j++
    const quote = src[j]
    if (quote === '"' || quote === "'") {
      const close = src.indexOf(quote, j + 1)
      const valueEnd = close === -1 ? src.length : close
      attrs.push({ name: m[0], value: src.slice(j + 1, valueEnd), start, end: Math.min(valueEnd + 1, src.length), valueStart: j + 1, valueEnd })
      i = Math.min(valueEnd + 1, src.length)
    } else {
      let k = j
      while (k < src.length && !/[\s>]/.test(src[k])) k++
      attrs.push({ name: m[0], value: src.slice(j, k), start, end: k, valueStart: j, valueEnd: k })
      i = k
    }
  }
}

export function parseTree(src: string): TreeNode[] {
  const root: TreeNode[] = []
  const stack: ElementNode[] = []
  const siblings = () => (stack.length ? stack[stack.length - 1].children : root)
  const pathFor = () => [...(stack.length ? stack[stack.length - 1].path : []), siblings().length]
  const pushRaw = (what: RawNode['what'], start: number, end: number) => {
    // Whitespace between elements is layout, not content.
    const text = src.slice(start, end)
    const lead = text.length - text.trimStart().length
    const trimmed = text.trim()
    if (!trimmed) return
    siblings().push({ kind: 'raw', what, path: pathFor(), start: start + lead, end: start + lead + trimmed.length })
  }
  const close = (node: ElementNode, closeStart: number, end: number) => {
    node.closeStart = closeStart
    node.end = end
  }

  let i = 0
  let textStart = 0
  const flushText = (upTo: number) => { if (upTo > textStart) pushRaw('text', textStart, upTo) }

  while (i < src.length) {
    const lt = src.indexOf('<', i)
    if (lt === -1) break

    if (src.startsWith('<!--', lt)) {
      flushText(lt)
      const endAt = src.indexOf('-->', lt + 4)
      const end = endAt === -1 ? src.length : endAt + 3
      pushRaw('comment', lt, end)
      i = textStart = end
      continue
    }

    if (src[lt + 1] === '/') {
      NAME.lastIndex = lt + 2
      const m = NAME.exec(src)
      const gt = src.indexOf('>', lt)
      const end = gt === -1 ? src.length : gt + 1
      const depth = m ? stack.map((n) => n.tag).lastIndexOf(m[0]) : -1
      if (depth === -1) { i = end; continue } // a stray closing tag: left in the surrounding text
      flushText(lt)
      // Anything still open inside it was never closed: it ends here.
      while (stack.length - 1 > depth) close(stack.pop()!, lt, lt)
      close(stack.pop()!, lt, end)
      i = textStart = end
      continue
    }

    NAME.lastIndex = lt + 1
    const m = NAME.exec(src)
    if (!m) { i = lt + 1; continue } // a bare "<" in text
    flushText(lt)
    const tag = m[0]
    const { attrs, end: openEnd, selfClosing } = readAttrs(src, NAME.lastIndex)
    const node: ElementNode = {
      kind: 'element', tag, path: pathFor(), start: lt, end: openEnd, openEnd, closeStart: openEnd, selfClosing, attrs, children: [],
    }
    siblings().push(node)
    i = textStart = openEnd
    if (selfClosing) continue

    if (CONTENT_TAGS.has(tag)) {
      const closeAt = src.indexOf(`</${tag}`, openEnd)
      if (closeAt === -1) {
        node.content = { start: openEnd, end: src.length }
        close(node, src.length, src.length)
      } else {
        const gt = src.indexOf('>', closeAt)
        node.content = { start: openEnd, end: closeAt }
        close(node, closeAt, gt === -1 ? src.length : gt + 1)
      }
      i = textStart = node.end
      continue
    }
    stack.push(node)
  }
  flushText(src.length)
  while (stack.length) close(stack.pop()!, src.length, src.length)
  return root
}

export function nodeAt(tree: TreeNode[], path: number[]): TreeNode | undefined {
  let list = tree
  let node: TreeNode | undefined
  for (const index of path) {
    node = list[index]
    if (!node) return undefined
    list = node.kind === 'element' ? node.children : []
  }
  return node
}

/** The first element with this tag, depth first (e.g. the `mj-body`). */
export function findTag(tree: TreeNode[], tag: string): ElementNode | undefined {
  for (const node of tree) {
    if (node.kind !== 'element') continue
    if (node.tag === tag) return node
    const inner = findTag(node.children, tag)
    if (inner) return inner
  }
  return undefined
}

/** The deepest node whose range holds this offset (cursor in the code -> selection in the tree). */
export function nodeAtOffset(tree: TreeNode[], offset: number): TreeNode | undefined {
  for (const node of tree) {
    if (offset < node.start || offset > node.end) continue
    return (node.kind === 'element' && nodeAtOffset(node.children, offset)) || node
  }
  return undefined
}

export const getAttr = (node: ElementNode, name: string) => node.attrs.find((a) => a.name === name)?.value

// ---- Edits: each takes the source and returns the new source ----------------------------

const escapeAttr = (v: string) => v.replace(/&(?!(?:[a-z]+|#\d+|#x[0-9a-f]+);)/gi, '&amp;').replace(/"/g, '&quot;')

const lineStart = (src: string, pos: number) => src.lastIndexOf('\n', pos - 1) + 1
const lineEnd = (src: string, pos: number) => { const n = src.indexOf('\n', pos); return n === -1 ? src.length : n }
const indentAt = (src: string, pos: number) => /^[ \t]*/.exec(src.slice(lineStart(src, pos), pos))![0]
const blank = (s: string) => s.trim() === ''

/** Set an attribute, or remove it with `null`. Other attributes and the layout are untouched. */
export function setAttribute(src: string, node: ElementNode, name: string, value: string | null): string {
  const attr = node.attrs.find((a) => a.name === name)
  if (attr) {
    if (value !== null) {
      // An unquoted value gets its quotes.
      const quoted = src[attr.valueStart - 1] === '"' || src[attr.valueStart - 1] === "'"
      return quoted
        ? src.slice(0, attr.valueStart) + (src[attr.valueStart - 1] === "'" ? value.replace(/'/g, '&#39;') : escapeAttr(value)) + src.slice(attr.valueEnd)
        : src.slice(0, attr.start) + `${name}="${escapeAttr(value)}"` + src.slice(attr.end)
    }
    // Remove it with the whitespace before it.
    let from = attr.start
    while (from > 0 && /\s/.test(src[from - 1])) from--
    return src.slice(0, from) + src.slice(attr.end)
  }
  if (value === null) return src
  // After the last attribute, or after the tag name.
  const at = node.attrs.length ? node.attrs[node.attrs.length - 1].end : node.start + 1 + node.tag.length
  return src.slice(0, at) + ` ${name}="${escapeAttr(value)}"` + src.slice(at)
}

/** Replace the inside of a content tag (mj-text, mj-button, …). */
export function setContent(src: string, node: ElementNode, content: string): string {
  if (node.content) return src.slice(0, node.content.start) + content + src.slice(node.content.end)
  if (node.selfClosing) {
    const open = src.slice(node.start, node.end).replace(/\s*\/>$/, '>')
    return src.slice(0, node.start) + open + content + `</${node.tag}>` + src.slice(node.end)
  }
  return src
}

type Splice = { at: number; remove: number; insert: string }
const apply = (src: string, splices: Splice[]) =>
  [...splices].sort((a, b) => b.at - a.at).reduce((s, e) => s.slice(0, e.at) + e.insert + s.slice(e.at + e.remove), src)

/** The range to cut so a node leaves no empty line behind when it had lines to itself. */
function removalRange(src: string, node: TreeNode): { start: number; end: number } {
  const ls = lineStart(src, node.start)
  const le = lineEnd(src, node.end)
  if (blank(src.slice(ls, node.start)) && blank(src.slice(node.end, le))) {
    return { start: ls, end: Math.min(le + 1, src.length) }
  }
  return { start: node.start, end: node.end }
}

/** `snippet` with its own indentation replaced by `indent`. */
function reindent(snippet: string, indent: string): string {
  const lines = snippet.replace(/^\n+|\s+$/g, '').split('\n')
  const own = Math.min(...lines.filter((l) => l.trim()).slice(1).map((l) => /^[ \t]*/.exec(l)![0].length), Infinity)
  const first = /^[ \t]*/.exec(lines[0])![0].length
  const base = Number.isFinite(own) ? Math.min(own, first || own) : first
  return lines.map((l, n) => (l.trim() ? indent + (n === 0 ? l.trimStart() : l.slice(Math.min(base, /^[ \t]*/.exec(l)![0].length))) : '')).join('\n')
}

/** Where and how to put a snippet as child `index` of `parent` (null = the top level). */
function insertion(src: string, tree: TreeNode[], parent: ElementNode | null, index: number, snippet: string): Splice {
  const children = parent ? parent.children : tree
  const unit = '  '
  const parentIndent = parent ? indentAt(src, parent.start) : ''
  const childIndent = children.length ? indentAt(src, children[0].start) : parent ? parentIndent + unit : ''
  const before = children[Math.max(0, Math.min(index, children.length))]

  if (before && index < children.length) {
    const ls = lineStart(src, before.start)
    return blank(src.slice(ls, before.start))
      ? { at: ls, remove: 0, insert: reindent(snippet, childIndent) + '\n' }
      : { at: before.start, remove: 0, insert: reindent(snippet, '') }
  }
  if (!parent) {
    const sep = src.length && !src.endsWith('\n') ? '\n' : ''
    return { at: src.length, remove: 0, insert: sep + reindent(snippet, childIndent) + '\n' }
  }
  if (parent.selfClosing) {
    // <mj-column /> -> <mj-column>\n  …\n</mj-column>
    const open = src.slice(parent.start, parent.end).replace(/\s*\/>$/, '>')
    return { at: parent.start, remove: parent.end - parent.start, insert: `${open}\n${reindent(snippet, childIndent)}\n${parentIndent}</${parent.tag}>` }
  }
  const ls = lineStart(src, parent.closeStart)
  // The closing tag has its line to itself: put the snippet on a new line above it.
  if (ls > parent.openEnd - 1 && blank(src.slice(ls, parent.closeStart))) {
    return { at: ls, remove: 0, insert: reindent(snippet, childIndent) + '\n' }
  }
  // <mj-column></mj-column>, or content and the closing tag sharing a line.
  return { at: parent.closeStart, remove: 0, insert: `\n${reindent(snippet, childIndent)}\n${parentIndent}` }
}

/** Insert `snippet` as child `index` of `parent` (null = the top level). */
export function insertNode(src: string, tree: TreeNode[], parent: ElementNode | null, index: number, snippet: string): string {
  return apply(src, [insertion(src, tree, parent, index, snippet)])
}

export function removeNode(src: string, node: TreeNode): string {
  const { start, end } = removalRange(src, node)
  return src.slice(0, start) + src.slice(end)
}

export function duplicateNode(src: string, tree: TreeNode[], node: TreeNode): string {
  const parent = node.path.length > 1 ? (nodeAt(tree, node.path.slice(0, -1)) as ElementNode) : null
  return insertNode(src, tree, parent, node.path[node.path.length - 1] + 1, src.slice(lineStartIfOwn(src, node), node.end))
}

const lineStartIfOwn = (src: string, node: TreeNode) => {
  const ls = lineStart(src, node.start)
  return blank(src.slice(ls, node.start)) ? ls : node.start
}

const isAncestor = (a: number[], b: number[]) => a.length <= b.length && a.every((n, i) => n === b[i])

/**
 * Move `node` to be child `index` of `parent` (null = the top level); `index` counts the
 * parent's children as they are now, the moved node included. A node cannot move into
 * itself: the source comes back unchanged.
 */
export function moveNode(src: string, tree: TreeNode[], node: TreeNode, parent: ElementNode | null, index: number): string {
  if (parent && isAncestor(node.path, parent.path)) return src
  const sameParent = isAncestor(parent?.path ?? [], node.path) && node.path.length === (parent?.path.length ?? 0) + 1
  const from = node.path[node.path.length - 1]
  if (sameParent && (index === from || index === from + 1)) return src
  const cut = removalRange(src, node)
  const put = insertion(src, tree, parent, index, src.slice(lineStartIfOwn(src, node), node.end))
  // Putting it "into" a self-closing parent rewrites that parent: it cannot overlap the cut.
  return apply(src, [{ at: cut.start, remove: cut.end - cut.start, insert: '' }, put])
}
