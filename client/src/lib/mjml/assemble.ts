import type { Block, Style } from '@/lib/api-client/types'
import { splitCss } from './css'
import { resolveSettings, resolveVars, toVariables, type ResolvedSettings } from './settings'

/**
 * Source MJML -> the MJML that gets compiled:
 *   1. a fragment (a block on its own) is wrapped into a document;
 *   2. `<mj-include path="slug" />` is replaced by that block, blocks inside blocks too;
 *   3. the brand style, then the overlay, go in at the START of <mj-head> (so the email's
 *      own head still wins): fonts, default attributes, classes, CSS;
 *   4. the subject and preheader become <mj-title> / <mj-preview> unless the email has them;
 *   5. every `var(--name)` is replaced by its value;
 *   6. `asset:hero.png` (in an attribute or a CSS url()) becomes the URL the caller gives for
 *      that image: a signed clean link in the editor, the public banded one in a server
 *      render, the client's own host in an export.
 *
 * With `keepLines` everything inserted stays on the line it was inserted at, so the line
 * numbers of MJML's validation errors are the lines of the source in the editor.
 */

export type AssembleWarning = { message: string; line?: number }

export type AssembleInput = {
  mjml: string
  blocks?: Pick<Block, 'slug' | 'mjml'>[]
  brand?: Pick<Style, 'settings' | 'css'> | null
  overlay?: Pick<Style, 'settings' | 'css'> | null
  subject?: string | null
  preheader?: string | null
  /** The workspace's images and the URL each `asset:{name}` resolves to in this render. */
  assets?: { name: string; url: string }[]
  keepLines?: boolean
}

export type AssembleResult = { mjml: string; warnings: AssembleWarning[]; settings: ResolvedSettings }

export const MAX_INCLUDE_DEPTH = 10

/** `asset:name` right after a quote or `url(`: an attribute value or a CSS url, not body copy. */
const ASSET_REF = /(["'(]\s*)asset:([A-Za-z0-9][A-Za-z0-9._-]*)/g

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
    if (block === undefined) return fail(`Block "${slug}" does not exist in this workspace.`)
    // A block saved as a whole document contributes its body.
    const body = /<mj-body\b[^>]*>([\s\S]*)<\/mj-body>/.exec(block)?.[1] ?? block
    const expanded = expandIncludes(body, blocks, warnings, keepLines, [...stack, slug], line)
    return keepLines ? oneLine(expanded) : expanded
  })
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
  const vars = toVariables(settings)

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
  for (const name of unknown) {
    const index = input.mjml.indexOf(`--${name}`)
    warnings.push({
      message: `var(--${name}) is not defined by the brand style or the overlay.`,
      line: index === -1 ? undefined : lineAt(input.mjml, index),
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
      message: `Image "${name}" is not in this workspace's images.`,
      line: index === -1 ? undefined : lineAt(input.mjml, index),
    })
  }

  return { mjml: doc, warnings, settings }
}
