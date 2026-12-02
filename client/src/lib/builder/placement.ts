import { includeSlug } from '@/lib/mjml/assemble'
import { canContain, includeSnippet, isContainer, specOf } from '@/lib/mjml/catalog'
import { findTag, getAttr, insertNode, nodeAt, parseTree, type ElementNode, type TreeNode } from '@/lib/mjml/tree'
import { inScope, parentOf, rootNodes, type Edit, type Path, type Scope } from './outline'

/** Something the palette adds: the tag that decides where it may go, and the MJML it inserts. */
export type NewItem = { tag: string; snippet: string }

/**
 * A block to add: its include, placed like what it holds (a header block of sections goes where
 * a section goes, a wordmark block of one text where a text goes). Unknown content: anywhere an
 * include may go.
 */
export function blockItem(block: { slug: string; mjml: string }): NewItem {
  const tree = parseTree(block.mjml)
  const first = (findTag(tree, 'mj-body')?.children ?? tree).find((n): n is ElementNode => n.kind === 'element')
  return { tag: first && specOf(first.tag) ? first.tag : 'mj-include', snippet: includeSnippet(block.slug) }
}

/** A snippet to add (the toolbar's Insert block / Insert image): an include is placed like its block. */
export function itemOf(snippet: string, blocks: readonly { slug: string; mjml: string }[] = []): NewItem | null {
  const first = parseTree(snippet).find((n): n is ElementNode => n.kind === 'element')
  if (!first) return null
  if (first.tag === 'mj-include') {
    const block = blocks.find((b) => b.slug === includeSlug(getAttr(first, 'path') ?? ''))
    if (block) return { ...blockItem(block), snippet }
  }
  return { tag: first.tag, snippet }
}

export type Placement = {
  parent: ElementNode | null
  index: number
  /** The item, wrapped in a section and/or column when where it goes needs one. */
  snippet: string
  /** Where the new item (not its wrapper) will be. */
  select: number[]
}

/** The section and/or column a `tag` needs to go into `parent` (a Text into a body: both). */
export function wrappersFor(parent: string | null, tag: string): string[] | null {
  for (const chain of [[], ['mj-column'], ['mj-section'], ['mj-section', 'mj-column']]) {
    const tags = [parent, ...chain, tag]
    if (tags.slice(1).every((t, i) => canContain(tags[i], t))) return chain
  }
  return null
}

const wrap = (snippet: string, chain: string[]): string =>
  chain.reduceRight((inner, tag) => `<${tag}>\n${inner.replace(/^/gm, '  ')}\n</${tag}>`, snippet)

type Level = { parent: ElementNode | null; tag: string | null; index: number }

/**
 * Where a new element goes, given the selection, in this order:
 *   1. right after the selected node, if its parent takes it;
 *   2. inside the selected node (at its end), if it takes it;
 *   3. after the branch it came from, in the nearest ancestor that takes it;
 *   with nothing selected, at the end of the scope (the body, or a block's top level).
 * When none of those takes it directly, the first of them that does with a section and/or column
 * around it gets it wrapped. Failing all that (a fragment's top level), the end of the scope.
 */
export function placeNew(tree: TreeNode[], scope: Scope, selected: Path | null, item: NewItem): Placement {
  const levels: Level[] = []
  const node = selected && inScope(scope, selected) ? nodeAt(tree, selected) : undefined
  if (node) {
    const i = node.path[node.path.length - 1]
    levels.push({ ...parentOf(tree, scope, node.path), index: i + 1 })
    if (node.kind === 'element' && isContainer(node)) levels.push({ parent: node, tag: node.tag, index: node.children.length })
    for (let a = parentOf(tree, scope, node.path).parent; a && a !== scope.parent; a = parentOf(tree, scope, a.path).parent) {
      levels.push({ ...parentOf(tree, scope, a.path), index: a.path[a.path.length - 1] + 1 })
    }
  } else {
    levels.push({ parent: scope.parent, tag: scope.tag, index: rootNodes(tree, scope).length })
  }

  const at = (level: Level, chain: string[]): Placement => ({
    parent: level.parent,
    index: level.index,
    snippet: wrap(item.snippet, chain),
    select: [...(level.parent?.path ?? []), level.index, ...chain.map(() => 0)],
  })
  const direct = levels.find((l) => canContain(l.tag, item.tag))
  if (direct) return at(direct, [])
  for (const level of levels) {
    const chain = wrappersFor(level.tag, item.tag)
    if (chain) return at(level, chain)
  }
  return at({ parent: scope.parent, tag: null, index: rootNodes(tree, scope).length }, [])
}

/** Insert a new element where `placeNew` says; the new element becomes the selection. */
export function insertNew(src: string, tree: TreeNode[], scope: Scope, selected: Path | null, item: NewItem): Edit {
  const p = placeNew(tree, scope, selected, item)
  return { src: insertNode(src, tree, p.parent, p.index, p.snippet), select: p.select }
}

/** Insert at a place the outline chose (a drop from the palette). */
export function insertAtTarget(src: string, tree: TreeNode[], target: { parent: ElementNode | null; index: number }, item: NewItem): Edit {
  return {
    src: insertNode(src, tree, target.parent, target.index, item.snippet),
    select: [...(target.parent?.path ?? []), target.index],
  }
}
