import { canContain, isContainer } from '@/lib/mjml/catalog'
import { duplicateNode, findTag, moveNode, nodeAt, nodeAtOffset, parseTree, removeNode, type ElementNode, type TreeNode } from '@/lib/mjml/tree'

/**
 * The visual builder's view of the tree: which part of the document it shows (its scope), where a
 * node may go, and the moves the outline offers. Everything here is pure: the source in, the
 * new source and the new selection out. The edits themselves are lib/mjml/tree's splices.
 */

/**
 * What the outline shows: the children of `parent` (the `mj-body`), or the top level of a block
 * (`parent` null). `tag` is what those children sit in, for `canContain`: `mj-body`, or for a
 * block fragment what `wrapFragment` will put around it (null when it is empty: anything goes).
 */
export type Scope = { parent: ElementNode | null; tag: string | null }

export type Path = number[]

const SECTION_LEVEL = new Set(['mj-section', 'mj-wrapper', 'mj-hero', 'mj-include'])

/** The scope of a template (its mj-body; null when it has none) or a block (its body, else its top level). */
export function scopeOf(tree: TreeNode[], kind: 'template' | 'block'): Scope | null {
  const body = findTag(tree, 'mj-body')
  if (body) return { parent: body, tag: 'mj-body' }
  if (kind === 'template') return null
  // As assemble's wrapFragment decides: section-level first element -> a body, else a column.
  const first = tree.find((n): n is ElementNode => n.kind === 'element')
  return { parent: null, tag: first ? (SECTION_LEVEL.has(first.tag) ? 'mj-body' : 'mj-column') : null }
}

export const rootNodes = (tree: TreeNode[], scope: Scope): TreeNode[] => (scope.parent ? scope.parent.children : tree)
const rootPath = (scope: Scope): number[] => scope.parent?.path ?? []

export const samePath = (a: Path | null | undefined, b: Path | null | undefined) =>
  !!a && !!b && a.length === b.length && a.every((n, i) => n === b[i])
export const pathKey = (p: Path) => p.join('.')
const isPrefix = (a: Path, b: Path) => a.length <= b.length && a.every((n, i) => n === b[i])

/** Is this path a node the outline shows (strictly inside the scope)? */
export const inScope = (scope: Scope, path: Path) => path.length > rootPath(scope).length && isPrefix(rootPath(scope), path)

const tagOf = (node: TreeNode | null | undefined) => (node && node.kind === 'element' ? node.tag : null)

/** The parent a node sits in (null: the top level), and the tag `canContain` checks against. */
export function parentOf(tree: TreeNode[], scope: Scope, path: Path): { parent: ElementNode | null; tag: string | null } {
  if (path.length - 1 === rootPath(scope).length) return { parent: scope.parent, tag: scope.tag }
  const parent = nodeAt(tree, path.slice(0, -1)) as ElementNode
  return { parent, tag: parent.tag }
}

/** May `node` (a tag, or null for a raw node) go directly inside `container`? */
const fits = (container: ElementNode, tag: string | null) => isContainer(container) && canContain(container.tag, tag)

/** Every element in document order (depth first), with its subtree. */
function* walk(nodes: TreeNode[]): Generator<TreeNode> {
  for (const n of nodes) {
    yield n
    if (n.kind === 'element') yield* walk(n.children)
  }
}

let cached: { src: string; tree: TreeNode[] } | null = null
/** parseTree, remembering the last source: the outline, the panels and the preview share one parse. */
export function treeOf(src: string): TreeNode[] {
  if (cached?.src !== src) cached = { src, tree: parseTree(src) }
  return cached.tree
}

// ---- Moves --------------------------------------------------------------------------------

/** Where a moved node ends up: `moveNode(src, tree, node, parent, index)` puts it at this path. */
export function pathAfterMove(from: Path, parentPath: Path, index: number): number[] {
  const depth = from.length - 1
  const out = [...parentPath]
  // Its old parent's later children (and so the target, if it is one of them) shift up by one.
  if (out.length > depth && isPrefix(from.slice(0, depth), out) && out[depth] > from[depth]) out[depth]--
  const sameParent = samePath(parentPath, from.slice(0, -1))
  return [...out, sameParent && index > from[depth] ? index - 1 : index]
}

export type Edit = { src: string; select: number[] | null }

/** Move a node to child `index` of `parent` (null: the top level), and where it lands. */
export function move(src: string, tree: TreeNode[], node: TreeNode, parent: ElementNode | null, index: number): Edit {
  return { src: moveNode(src, tree, node, parent, index), select: pathAfterMove(node.path, parent?.path ?? [], index) }
}

/**
 * One step up (-1) or down (+1) in document order, to the next place the node may go:
 *   - past its neighbour, or into it when the neighbour is a container that takes it
 *     (a column moving up into the end of the previous section);
 *   - at the edge of its parent: out of it, when the grandparent takes it; else into the nearest
 *     container that takes it in the parent's neighbours, then theirs (a text moving up from the
 *     top of a column goes to the end of the previous column).
 * Null when there is nowhere to go (the edge of the email).
 */
export function moveStep(src: string, tree: TreeNode[], scope: Scope, path: Path, dir: -1 | 1): Edit | null {
  const node = nodeAt(tree, path)
  if (!node || !inScope(scope, path)) return null
  const tag = tagOf(node)
  const { parent } = parentOf(tree, scope, path)
  const siblings = parent ? parent.children : rootNodes(tree, scope)
  const i = path[path.length - 1]

  // The nearest container in `candidate`'s subtree (itself included) that takes the node: the
  // outermost one, as its end (moving up) or its start (moving down) is closest in the text.
  const target = (candidate: TreeNode): ElementNode | undefined => {
    let best: ElementNode | undefined
    for (const n of walk([candidate])) {
      if (n.kind !== 'element' || isPrefix(path, n.path) || !fits(n, tag)) continue
      if (!best || (dir < 0 ? n.closeStart > best.closeStart : n.openEnd < best.openEnd)) best = n
    }
    return best
  }
  const into = (c: ElementNode) => move(src, tree, node, c, dir < 0 ? c.children.length : 0)

  const neighbour = siblings[i + dir]
  if (neighbour) {
    const c = target(neighbour)
    return c ? into(c) : move(src, tree, node, parent, dir < 0 ? i - 1 : i + 2)
  }
  // At the edge of its parent. The top level of the scope is the edge of the email.
  if (!parent || parent === scope.parent) return null
  const grand = parentOf(tree, scope, parent.path)
  if (canContain(grand.tag, tag)) {
    const p = parent.path[parent.path.length - 1]
    return move(src, tree, node, grand.parent, dir < 0 ? p : p + 1)
  }
  // Across: the parent's neighbours, then the grandparent's, … up to the scope.
  for (let a: ElementNode | null = parent; a && a !== scope.parent; a = parentOf(tree, scope, a.path).parent) {
    const { parent: up } = parentOf(tree, scope, a.path)
    const list = up ? up.children : rootNodes(tree, scope)
    const at = a.path[a.path.length - 1]
    for (let j = at + dir; j >= 0 && j < list.length; j += dir) {
      const c = target(list[j])
      if (c) return into(c)
    }
  }
  return null
}

/** Delete a node; the selection moves to its neighbour. */
export function removeAt(src: string, tree: TreeNode[], scope: Scope, path: Path): Edit | null {
  const node = nodeAt(tree, path)
  if (!node || !inScope(scope, path)) return null
  return { src: removeNode(src, node), select: selectionAfterRemove(tree, scope, path) }
}

/** Duplicate a node; the copy, right after it, becomes the selection. */
export function duplicateAt(src: string, tree: TreeNode[], scope: Scope, path: Path): Edit | null {
  const node = nodeAt(tree, path)
  if (!node || !inScope(scope, path)) return null
  return { src: duplicateNode(src, tree, node), select: [...path.slice(0, -1), path[path.length - 1] + 1] }
}

// ---- Drag and drop ------------------------------------------------------------------------

export type DropZone = 'before' | 'after' | 'inside'
/** What is being dragged: a node of the outline, or a new element from the palette. */
export type Dragged = { path: Path; tag: string | null } | { path: null; tag: string | null }
export type DropTarget = { parent: ElementNode | null; index: number }

/** Where a drop on `over` (in `zone`) puts the dragged thing, or null when it may not go there. */
export function dropTarget(tree: TreeNode[], scope: Scope, dragged: Dragged, over: Path | 'end', zone: DropZone): DropTarget | null {
  if (over === 'end') {
    const target = { parent: scope.parent, index: rootNodes(tree, scope).length }
    return canContain(scope.tag, dragged.tag) && !(dragged.path && isNoop(dragged.path, target)) ? target : null
  }
  const node = nodeAt(tree, over)
  if (!node || !inScope(scope, over)) return null
  // Never into itself or its own subtree.
  if (dragged.path && isPrefix(dragged.path, over)) return null
  let target: DropTarget
  if (zone === 'inside') {
    if (node.kind !== 'element' || !fits(node, dragged.tag)) return null
    target = { parent: node, index: node.children.length }
  } else {
    const { parent, tag } = parentOf(tree, scope, over)
    if (!canContain(tag, dragged.tag)) return null
    target = { parent, index: over[over.length - 1] + (zone === 'after' ? 1 : 0) }
  }
  return dragged.path && isNoop(dragged.path, target) ? null : target
}

/** A drop that leaves the node where it is. */
const isNoop = (from: Path, { parent, index }: DropTarget) =>
  samePath(from.slice(0, -1), parent?.path ?? []) && (index === from[from.length - 1] || index === from[from.length - 1] + 1)

// ---- Selection ----------------------------------------------------------------------------

/** After removing the node at `path`: its next sibling, else the previous one, else its parent. */
export function selectionAfterRemove(tree: TreeNode[], scope: Scope, path: Path): number[] | null {
  const { parent } = parentOf(tree, scope, path)
  const siblings = parent ? parent.children : rootNodes(tree, scope)
  const i = path[path.length - 1]
  if (i + 1 < siblings.length) return [...path] // the next one moves into its place
  if (i > 0) return [...path.slice(0, -1), i - 1]
  return parent && parent !== scope.parent ? [...parent.path] : null
}

/** The node under the code cursor, if the outline shows it. */
export function selectionAtOffset(tree: TreeNode[], scope: Scope, offset: number): number[] | null {
  const found = nodeAtOffset(tree, offset)
  return found && inScope(scope, found.path) ? [...found.path] : null
}

/** A selection that still points at a node in scope after the source changed, else null. */
export const validSelection = (tree: TreeNode[], scope: Scope | null, path: Path | null): number[] | null =>
  scope && path && inScope(scope, path) && nodeAt(tree, path) ? [...path] : null

/** `expanded` is null for a row with nothing inside it. */
export type OutlineRow = { node: TreeNode; level: number; posinset: number; setsize: number; container: boolean; expanded: boolean | null }

/** The outline's visible rows, depth first, skipping the inside of collapsed containers. */
export function visibleRows(nodes: TreeNode[], collapsed: ReadonlySet<string>, level = 1): OutlineRow[] {
  return nodes.flatMap((node, i) => {
    const container = node.kind === 'element' && isContainer(node)
    const kids = node.kind === 'element' ? node.children : []
    const expanded = kids.length > 0 ? !collapsed.has(pathKey(node.path)) : null
    const row: OutlineRow = { node, level, posinset: i + 1, setsize: nodes.length, container, expanded }
    return [row, ...(expanded ? visibleRows(kids, collapsed, level + 1) : [])]
  })
}
