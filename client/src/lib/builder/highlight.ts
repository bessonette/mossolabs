import type { AssembleInput } from '@/lib/mjml/assemble'
import { addClasses, CLASSED_TAGS } from '@/lib/mjml/assemble'
import type { ElementNode, TreeNode } from '@/lib/mjml/tree'
import { rootNodes, samePath, scopeOf, treeOf, type Path } from './outline'
import { nodeClass } from './preview-frame'

/**
 * The preview's outline of the selected element. The app cannot draw on the preview iframe (it
 * never has the app's origin), so the PREVIEW ONLY gets a copy of the source in which the
 * selected element carries one more css-class, and a CSS rule that outlines that class. The
 * saved source and every export never see either.
 */

/** Rosso, the brand's red: an email being built rarely uses it, so the outline stands out. */
export const PREVIEW_OUTLINE_COLOR = '#C92A18'
export const SELECTED_CLASS = 'mosso-builder-selected'
export const SELECTED_CSS = `.${SELECTED_CLASS} { outline: 2px solid ${PREVIEW_OUTLINE_COLOR} !important; outline-offset: -2px !important; }`

/** What the preview can outline: what renders with a css-class, and an include (its block's outermost elements get it). */
export const canOutline = (node: TreeNode | undefined | null): node is ElementNode =>
  !!node && node.kind === 'element' && (CLASSED_TAGS.has(node.tag) || node.tag === 'mj-include')

/** The source with the class added to this element's opening tag (on its own line: line numbers stay). */
export function markSelected(src: string, node: TreeNode | undefined | null): string {
  return canOutline(node) ? addClasses(src, [{ node, cls: SELECTED_CLASS }]) : src
}

type PreviewInput = Omit<AssembleInput, 'keepLines'>

/** The input with the outline's rule on its last stylesheet, whose css is inlined onto the elements. */
function withOutlineRule<T extends PreviewInput>(input: T, mjml: string): T {
  if (input.overlay) return { ...input, mjml, overlay: { ...input.overlay, css: `${input.overlay.css ?? ''}\n${SELECTED_CSS}` } }
  return { ...input, mjml, brand: { settings: input.brand?.settings ?? {}, css: `${input.brand?.css ?? ''}\n${SELECTED_CSS}` } }
}

/**
 * What the Build view's preview compiles: every element the outline shows carries its tree
 * path as a class (`mosso-n-0-2-1`), so a click in the preview can say which one it hit
 * (preview-frame.ts), and the selected one its outline. Never use it for an export.
 */
export function withBuildMarks<T extends PreviewInput>(input: T, kind: 'template' | 'block', selected: Path | null): T {
  const tree = treeOf(input.mjml)
  const scope = scopeOf(tree, kind)
  if (!scope) return input
  const targets: { node: ElementNode; cls: string }[] = []
  let outlined = false
  const visit = (nodes: TreeNode[]) => {
    for (const node of nodes) {
      if (node.kind !== 'element') continue
      if (canOutline(node)) {
        const isSelected = samePath(node.path, selected)
        outlined ||= isSelected
        targets.push({ node, cls: isSelected ? `${nodeClass(node.path)} ${SELECTED_CLASS}` : nodeClass(node.path) })
      }
      visit(node.children)
    }
  }
  visit(rootNodes(tree, scope))
  if (!targets.length) return input
  const mjml = addClasses(input.mjml, targets)
  return outlined ? withOutlineRule(input, mjml) : { ...input, mjml }
}
