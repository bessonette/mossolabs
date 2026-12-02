import type { AssembleInput } from '@/lib/mjml/assemble'
import { getAttr, setAttribute, type TreeNode } from '@/lib/mjml/tree'

/**
 * The preview's outline of the selected element. The preview iframe is `sandbox=""` (no scripts),
 * so the app cannot draw on it: instead the PREVIEW ONLY gets a copy of the source in which the
 * selected element carries one more css-class, and a CSS rule that outlines that class. The
 * saved source and every export never see either.
 */

/** Rosso, the brand's red: an email being built rarely uses it, so the outline stands out. */
export const PREVIEW_OUTLINE_COLOR = '#C92A18'
export const SELECTED_CLASS = 'mosso-builder-selected'
export const SELECTED_CSS = `.${SELECTED_CLASS} { outline: 2px solid ${PREVIEW_OUTLINE_COLOR} !important; outline-offset: -2px !important; }`

/** Elements that take a css-class (mj-include, mj-raw and comments do not: they get no outline). */
const OUTLINED = new Set([
  'mj-section', 'mj-column', 'mj-group', 'mj-wrapper', 'mj-hero', 'mj-text', 'mj-image', 'mj-button', 'mj-divider',
  'mj-spacer', 'mj-social', 'mj-social-element', 'mj-table', 'mj-navbar', 'mj-accordion', 'mj-carousel',
])

export const canOutline = (node: TreeNode | undefined | null): boolean => !!node && node.kind === 'element' && OUTLINED.has(node.tag)

/** The source with the class added to this element's opening tag (on its own line: line numbers stay). */
export function markSelected(src: string, node: TreeNode | undefined | null): string {
  if (!node || node.kind !== 'element' || !canOutline(node)) return src
  const own = getAttr(node, 'css-class')?.trim()
  return setAttribute(src, node, 'css-class', own ? `${own} ${SELECTED_CLASS}` : SELECTED_CLASS)
}

type PreviewInput = Omit<AssembleInput, 'keepLines'>

/** What the preview compiles: the input with the selection outlined. Never use it for an export. */
export function withSelection<T extends PreviewInput>(input: T, node: TreeNode | undefined | null): T {
  if (!canOutline(node)) return input
  const mjml = markSelected(input.mjml, node)
  // The rule rides on the last stylesheet, whose css is inlined onto the elements.
  if (input.overlay) return { ...input, mjml, overlay: { ...input.overlay, css: `${input.overlay.css ?? ''}\n${SELECTED_CSS}` } }
  return { ...input, mjml, brand: { settings: input.brand?.settings ?? {}, css: `${input.brand?.css ?? ''}\n${SELECTED_CSS}` } }
}
