/** Walking a pop-up's Puck document. A leaf module: fonts.ts and the looks import it without a cycle. */

export type Node = { type: string; props: Record<string, unknown> }

/** Every node of the document, depth first, slots included. */
export function* nodes(content: readonly unknown[]): Generator<Node> {
  for (const n of content) {
    if (!n || typeof n !== 'object' || !('type' in n) || !('props' in n)) continue
    const node = n as Node
    yield node
    for (const value of Object.values(node.props ?? {})) {
      if (Array.isArray(value)) yield* nodes(value)
    }
  }
}
