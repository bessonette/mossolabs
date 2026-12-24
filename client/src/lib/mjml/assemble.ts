import type { Block, Style } from '@/lib/api-client/types'
import { splitCss } from './css'
import { resolveOnly, resolveSettings, resolveVars, toVariables, VARIABLE_NAME, variableRefs, withEmailVariables, type EmailVariable, type ResolvedSettings, type Variables } from './settings'
import { getAttr, parseTree, setAttribute, type ElementNode } from './tree'
import { hasUtm, tagLinks, type Utm } from './utm'

/**
 * Source MJML -> the MJML that gets compiled:
 *   1. a fragment (a block on its own) is wrapped into a document;
 *   2. `<mj-include path="slug" />` is replaced by that block, blocks inside blocks too;
 *      any other attribute on the include is a parameter: `<mj-include path="cta" cta-url="…" />`
 *      sets var(--cta-url) for that one use of the block (and the blocks inside it), so an
 *      email can use a block twice with different values. One attribute is not a parameter:
 *      `css-class` on an include goes onto the block's outermost elements, as it would on
 *      any other element (the Build view's preview finds an included block by it);
 *   3. the brand style, then the overlay, go in at the START of <mj-head> (so the email's
 *      own head still wins): fonts, default attributes, classes, CSS;
 *   4. the subject and preheader become <mj-title> / <mj-preview> unless the email has them;
 *   5. every `var(--name)` is replaced by its value: the brand's, then the overlay's, then the
 *      email's own variables (a CTA link set once and used in several places). Blocks are
 *      already in the document by then, so an email's variables reach the blocks it includes;
 *   6. `asset:hero.png` (in an attribute or a CSS url()) becomes the URL the caller gives for
 *      that image: a signed clean link in the editor, the public banded one in a server
 *      render, the client's own host in an export.
 *      `countdown:slug` the same way becomes that countdown's image (lib/builder/countdowns.ts:
 *      the banded preview in the editor and a server render, the live, counted one in an export),
 *      and `goal:slug` that goal's image (lib/builder/goals.ts, likewise).
 *   7. with `utm`, every http(s) link in the body gets the campaign's utm_ parameters (one
 *      a link already carries is kept).
 *
 * With `keepLines` everything inserted stays on the line it was inserted at, so the line
 * numbers of MJML's validation errors are the lines of the source in the editor.
 */

/** `variable`: the warning is about this `var(--name)` having no value. */
export type AssembleWarning = { message: string; line?: number; variable?: string }

export type AssembleInput = {
  mjml: string
  blocks?: Pick<Block, 'slug' | 'mjml'>[]
  brand?: Pick<Style, 'settings' | 'css'> | null
  overlay?: Pick<Style, 'settings' | 'css'> | null
  subject?: string | null
  preheader?: string | null
  /** The email's own variables. They win over the styles' and reach every included block. */
  variables?: readonly EmailVariable[] | null
  /** Campaign tracking added to every link in the body. */
  utm?: Utm | null
  /** The workspace's images and the URL each `asset:{name}` resolves to in this render. */
  assets?: { name: string; url: string }[]
  /**
   * The workspace's countdowns and the URL each `countdown:{slug}` resolves to in this render;
   * null for an evergreen one, which an email cannot show.
   */
  countdowns?: { slug: string; url: string | null }[]
  /** The workspace's goals and the URL each `goal:{slug}` resolves to in this render. */
  goals?: { slug: string; url: string }[]
  keepLines?: boolean
}

export type AssembleResult = { mjml: string; warnings: AssembleWarning[]; settings: ResolvedSettings }

export const MAX_INCLUDE_DEPTH = 10

/** `asset:name` right after a quote or `url(`: an attribute value or a CSS url, not body copy. */
const ASSET_REF = /(["'(]\s*)asset:([A-Za-z0-9][A-Za-z0-9._-]*)/g

/** `countdown:slug`, in the same places. */
const COUNTDOWN_REF = /(["'(]\s*)countdown:([a-z0-9]+(?:-[a-z0-9]+)*)/g

/** The countdown slugs a piece of MJML refers to. */
export function referencedCountdowns(text: string): string[] {
  return [...new Set([...text.matchAll(COUNTDOWN_REF)].map((m) => m[2]))]
}

/** `goal:slug`, in the same places. */
const GOAL_REF = /(["'(]\s*)goal:([a-z0-9]+(?:-[a-z0-9]+)*)/g

/** The goal slugs a piece of MJML refers to. */
export function referencedGoals(text: string): string[] {
  return [...new Set([...text.matchAll(GOAL_REF)].map((m) => m[2]))]
}

/** The image names a piece of MJML (or CSS) refers to. */
export function referencedAssets(text: string): string[] {
  return [...new Set([...text.matchAll(ASSET_REF)].map((m) => m[2]))]
}

const COMMENT_OR_INCLUDE = /<!--[\s\S]*?-->|<mj-include\b([^>]*?)\/?>(?:\s*<\/mj-include>)?/g
const SECTION_LEVEL = /^\s*(?:<!--[\s\S]*?-->\s*)*<(?:mj-section|mj-wrapper|mj-hero|mj-include)\b/

const attr = (attrs: string, name: string) =>
  new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attrs)?.slice(1).find((v) => v !== undefined)
const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const lineAt = (text: string, index: number) => text.slice(0, index).split('\n').length
const oneLine = (s: string) => s.replace(/\s*\n\s*/g, ' ')

/** `./blocks/footer.mjml` and `footer` are the same block. */
export const includeSlug = (path: string) =>
  path.trim().replace(/^\.?\//, '').replace(/^blocks\//, '').replace(/\.mjml$/, '')

/** The slugs a piece of MJML includes directly. */
export function includedSlugs(mjml: string): string[] {
  const slugs = new Set<string>()
  for (const m of mjml.matchAll(COMMENT_OR_INCLUDE)) {
    const path = m[1] !== undefined ? attr(m[1], 'path') : undefined
    if (path) slugs.add(includeSlug(path))
  }
  return [...slugs]
}

/** An include's own attributes; the rest are parameters. */
const INCLUDE_ATTRS = new Set(['path', 'type', 'css-inline', 'css-class'])
const ANY_ATTR = /([a-zA-Z][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g

/**
 * The parameters an include passes to its block: every attribute that is a variable name.
 * Values stay as written (already safe inside an attribute), so one can be `var(--other)`.
 */
export function includeParams(attrs: string): Variables {
  const params: Variables = {}
  for (const m of attrs.matchAll(ANY_ATTR)) {
    const name = m[1].toLowerCase()
    if (INCLUDE_ATTRS.has(name) || !VARIABLE_NAME.test(name)) continue
    params[name] = m[2] ?? m[3].replace(/"/g, '&quot;')
  }
  return params
}

/** The elements that render with a `css-class` (mj-raw, mj-include and text do not). */
export const CLASSED_TAGS: ReadonlySet<string> = new Set([
  'mj-section', 'mj-column', 'mj-group', 'mj-wrapper', 'mj-hero', 'mj-text', 'mj-image', 'mj-button', 'mj-divider',
  'mj-spacer', 'mj-social', 'mj-social-element', 'mj-table', 'mj-navbar', 'mj-accordion', 'mj-carousel',
])

/** `cls` added to the css-class of these elements. Splices only inside their opening tags: no line moves. */
export function addClasses(src: string, targets: readonly { node: ElementNode; cls: string }[]): string {
  // From the end, so the offsets of the ones still to do stay true.
  return [...targets]
    .sort((a, b) => b.node.start - a.node.start)
    .reduce((out, { node, cls }) => {
      const own = getAttr(node, 'css-class')?.trim()
      return setAttribute(out, node, 'css-class', own ? `${own} ${cls}` : cls)
    }, src)
}

/** An include's css-class, given to the outermost elements of what it brought in. */
function classOutermost(mjml: string, cls: string): string {
  const targets = parseTree(mjml).flatMap((node) => (node.kind === 'element' && CLASSED_TAGS.has(node.tag) ? [{ node, cls }] : []))
  return addClasses(mjml, targets)
}

function expandIncludes(
  source: string,
  blocks: Map<string, string>,
  warnings: AssembleWarning[],
  keepLines: boolean,
  stack: string[] = [],
  topLine?: number,
): string {
  return source.replace(COMMENT_OR_INCLUDE, (whole, attrs: string | undefined, index: number) => {
    if (attrs === undefined) return whole // a comment
    const line = topLine ?? lineAt(source, index)
    const fail = (message: string) => {
      warnings.push({ message, line })
      return `<!-- ${message.replace(/--/g, '- -')} -->`
    }
    const path = attr(attrs, 'path')
    if (!path) return fail('An mj-include needs a path: <mj-include path="block-slug" />.')
    if (attr(attrs, 'type')) return fail(`mj-include type="${attr(attrs, 'type')}" is not supported. Include a block by its slug.`)
    const slug = includeSlug(path)
    if (stack.includes(slug)) return fail(`Block "${slug}" includes itself (${[...stack, slug].join(' → ')}).`)
    if (stack.length >= MAX_INCLUDE_DEPTH) return fail(`Blocks are nested more than ${MAX_INCLUDE_DEPTH} deep at "${slug}".`)
    const block = blocks.get(slug)
    if (block === undefined) return fail(`Block "${slug}" does not exist for this client.`)
    // A block saved as a whole document contributes its body.
    const body = /<mj-body\b[^>]*>([\s\S]*)<\/mj-body>/.exec(block)?.[1] ?? block
    // Inner includes are expanded first, so an inner include's own parameter wins over this one.
    const resolved = resolveOnly(expandIncludes(body, blocks, warnings, keepLines, [...stack, slug], line), includeParams(attrs))
    const cls = attr(attrs, 'css-class')?.trim()
    const expanded = cls ? classOutermost(resolved, cls) : resolved
    return keepLines ? oneLine(expanded) : expanded
  })
}

/** A `var(--name)` inside an included block that no include on the way down gives a value. */
export type BlockVariableRef = {
  name: string
  fallback: boolean
  /** The block that uses it. */
  slug: string
  /** Where in the source the include that brings it in is (the top-level one). */
  index: number
}

/**
 * What the blocks a piece of MJML includes (directly or through other blocks) ask for, as
 * the email would have to provide it: a name an include passes as a parameter is not listed.
 */
export function blockVariableRefs(mjml: string, blocks: ReadonlyMap<string, string>): BlockVariableRef[] {
  const out: BlockVariableRef[] = []
  const walk = (source: string, given: ReadonlySet<string>, stack: string[], top?: number) => {
    for (const m of source.matchAll(COMMENT_OR_INCLUDE)) {
      const path = m[1] !== undefined ? attr(m[1], 'path') : undefined
      if (!path) continue
      const slug = includeSlug(path)
      const block = blocks.get(slug)
      if (block === undefined || stack.includes(slug) || stack.length >= MAX_INCLUDE_DEPTH) continue
      const index = top ?? m.index
      const here = new Set([...given, ...Object.keys(includeParams(m[1]))])
      for (const ref of variableRefs(block)) {
        if (!here.has(ref.name)) out.push({ name: ref.name, fallback: ref.fallback, slug, index })
      }
      walk(block, here, [...stack, slug], index)
    }
  }
  walk(mjml, new Set(), [])
  return out
}

/** A block on its own is not a document: give it a body (and a column when it needs one). */
export function wrapFragment(mjml: string): string {
  if (/<mjml\b/.test(mjml)) return mjml
  if (/<mj-body\b/.test(mjml)) return `<mjml>${mjml}</mjml>`
  return SECTION_LEVEL.test(mjml)
    ? `<mjml><mj-body>${mjml}</mj-body></mjml>`
    : `<mjml><mj-body><mj-section><mj-column>${mjml}</mj-column></mj-section></mj-body></mjml>`
}

/** The head a style generates. Values are var() references, resolved with everything else. */
export function generateHead(settings: ResolvedSettings, sheets: string[]): string {
  const css = sheets.map(splitCss)
  const inline = ['a { color: var(--color-link); }', ...css.map((c) => c.inline)].filter(Boolean).join('\n')
  const rest = css.map((c) => c.rest).filter(Boolean).join('\n')
  const pad = 'padding="10px var(--gutter)"'
  return [
    ...settings.fonts.web.map((f) => `<mj-font name="${escapeAttr(f.name)}" href="${escapeAttr(f.url)}" />`),
    '<mj-attributes>',
    '<mj-all font-family="var(--font-body)" />',
    `<mj-text color="var(--color-text)" font-size="var(--size-base)" line-height="var(--line-height)" ${pad} />`,
    `<mj-button background-color="var(--color-primary)" color="var(--color-on-primary)" border-radius="var(--button-radius)" font-size="var(--size-base)" ${pad} />`,
    `<mj-image ${pad} />`,
    `<mj-divider border-color="var(--color-muted)" border-width="1px" ${pad} />`,
    ...(['h1', 'h2', 'h3'] as const).map(
      (h) => `<mj-class name="${h}" font-family="var(--font-heading)" font-size="var(--size-${h})" line-height="1.2" />`,
    ),
    '<mj-class name="muted" color="var(--color-muted)" />',
    '<mj-class name="surface" background-color="var(--color-surface)" />',
    '<mj-class name="primary" background-color="var(--color-primary)" color="var(--color-on-primary)" />',
    '</mj-attributes>',
    `<mj-style inline="inline">${inline}</mj-style>`,
    rest ? `<mj-style>${rest}</mj-style>` : '',
  ].filter(Boolean).join('\n')
}

export function assemble(input: AssembleInput): AssembleResult {
  const keepLines = input.keepLines ?? false
  const warnings: AssembleWarning[] = []
  const settings = resolveSettings(input.brand?.settings, input.overlay?.settings)
  const vars = withEmailVariables(toVariables(settings), input.variables)

  let doc = wrapFragment(input.mjml)
  doc = expandIncludes(doc, new Map((input.blocks ?? []).map((b) => [b.slug, b.mjml])), warnings, keepLines)

  let head = generateHead(settings, [input.brand?.css ?? '', input.overlay?.css ?? ''])
  if (input.subject && !/<mj-title\b/.test(doc)) head += `\n<mj-title>${escapeText(input.subject)}</mj-title>`
  if (input.preheader && !/<mj-preview\b/.test(doc)) head += `\n<mj-preview>${escapeText(input.preheader)}</mj-preview>`
  if (keepLines) head = oneLine(head)
  const nl = keepLines ? '' : '\n'

  if (/<mj-head\b[^>]*\/>/.test(doc)) doc = doc.replace(/<mj-head\b[^>]*\/>/, '<mj-head></mj-head>')
  if (/<mj-head\b[^>]*>/.test(doc)) {
    doc = doc.replace(/<mj-head\b[^>]*>/, (open) => `${open}${nl}${head}${nl}`)
  } else {
    doc = doc.replace(/<mjml\b[^>]*>/, (open) => `${open}${nl}<mj-head>${nl}${head}${nl}</mj-head>`)
  }

  // The brand's width and page colour, unless the email sets its own.
  doc = doc.replace(/<mj-body\b([^>]*?)(\/?)>/, (_whole, attrs: string, selfClosing: string) => {
    let extra = ''
    if (attr(attrs, 'width') === undefined) extra += ' width="var(--width)"'
    if (attr(attrs, 'background-color') === undefined) extra += ' background-color="var(--color-background)"'
    return `<mj-body${attrs.trimEnd()}${extra}${selfClosing ? ' /' : ''}>`
  })

  const unknown = new Set<string>()
  doc = resolveVars(doc, vars, unknown)
  const blocks = new Map((input.blocks ?? []).map((b) => [b.slug, b.mjml]))
  for (const name of unknown) {
    const at = variableRefs(input.mjml).find((r) => r.name === name)
    const from = at ? undefined : blockVariableRefs(input.mjml, blocks).find((r) => r.name === name && !r.fallback)
    warnings.push({
      message: from
        ? `Block "${from.slug}" uses var(--${name}), which is not set. Add it to the email's variables, pass it on the include (${name}="…"), or give it a fallback in the block: var(--${name}, …).`
        : `var(--${name}) is not set by the email's variables, the brand style or the overlay.`,
      line: at ? lineAt(input.mjml, at.index) : from ? lineAt(input.mjml, from.index) : undefined,
      variable: name,
    })
  }

  const urls = new Map((input.assets ?? []).map((a) => [a.name, a.url]))
  const missing = new Set<string>()
  doc = doc.replace(ASSET_REF, (whole, before: string, name: string) => {
    const url = urls.get(name)
    if (url === undefined) {
      missing.add(name)
      return whole
    }
    return before + escapeAttr(url)
  })
  for (const name of missing) {
    const index = input.mjml.indexOf(`asset:${name}`)
    warnings.push({
      message: `Image "${name}" is not among this client's images.`,
      line: index === -1 ? undefined : lineAt(input.mjml, index),
    })
  }

  const countdowns = new Map((input.countdowns ?? []).map((c) => [c.slug, c.url]))
  const unknownCountdowns = new Set<string>()
  const evergreen = new Set<string>()
  doc = doc.replace(COUNTDOWN_REF, (whole, before: string, slug: string) => {
    const url = countdowns.get(slug)
    if (url === undefined) unknownCountdowns.add(slug)
    else if (url === null) evergreen.add(slug)
    else return before + escapeAttr(url)
    return whole
  })
  for (const slug of unknownCountdowns) {
    const index = input.mjml.indexOf(`countdown:${slug}`)
    warnings.push({
      message: `Countdown "${slug}" is not among this client's countdowns.`,
      line: index === -1 ? undefined : lineAt(input.mjml, index),
    })
  }
  for (const slug of evergreen) {
    const index = input.mjml.indexOf(`countdown:${slug}`)
    warnings.push({
      message: `Countdown "${slug}" counts from each visitor's first view, which an email cannot know. Use a countdown to a deadline.`,
      line: index === -1 ? undefined : lineAt(input.mjml, index),
    })
  }

  const goals = new Map((input.goals ?? []).map((g) => [g.slug, g.url]))
  const unknownGoals = new Set<string>()
  doc = doc.replace(GOAL_REF, (whole, before: string, slug: string) => {
    const url = goals.get(slug)
    if (url !== undefined) return before + escapeAttr(url)
    unknownGoals.add(slug)
    return whole
  })
  for (const slug of unknownGoals) {
    const index = input.mjml.indexOf(`goal:${slug}`)
    warnings.push({
      message: `Goal "${slug}" is not among this client's goals.`,
      line: index === -1 ? undefined : lineAt(input.mjml, index),
    })
  }

  if (hasUtm(input.utm)) doc = tagLinks(doc, input.utm)

  return { mjml: doc, warnings, settings }
}
