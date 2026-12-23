import { describe, expect, it } from 'vitest'
import { assemble } from '@/lib/mjml/assemble'
import { compile } from '@/lib/mjml/compile'
import { ELEMENTS } from '@/lib/mjml/catalog'
import { resolveSettings, toVariables } from '@/lib/mjml/settings'
import { nodeAt, parseTree, removeNode, type ElementNode, type TreeNode } from '@/lib/mjml/tree'
import {
  COALESCE_MS,
  SELECTED_CLASS,
  colorVariables,
  dropTarget,
  emptyHistory,
  insertNew,
  lengthVariables,
  markSelected,
  moveStep,
  otherAttributes,
  pathAfterMove,
  placeNew,
  readAttr,
  record,
  redo,
  scopeOf,
  selectionAfterRemove,
  selectionAtOffset,
  blockItem,
  itemOf,
  undo,
  visibleRows,
  withBuildMarks,
  wrappersFor,
} from '.'
import { specOf } from '@/lib/mjml/catalog'

const DOC = `<mjml>
  <mj-body>
    <!-- header -->
    <mj-include path="header" />
    {{#if vip}}
    <mj-section padding="16px 0">
      <mj-column>
        <mj-text mj-class="h1">Hello</mj-text>
        <mj-button href="https://example.com">Go</mj-button>
      </mj-column>
      <mj-column>
        <mj-image src="asset:a.png" />
      </mj-column>
    </mj-section>
    {{/if}}
    <mj-section>
      <mj-column>
        <mj-text>Second</mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`
// Paths: body [0,0]; comment [0,0,0]; include [0,0,1]; {{#if}} [0,0,2]; section A [0,0,3]
// (column A1 [0,0,3,0]: text, button; column A2 [0,0,3,1]: image); {{/if}} [0,0,4]; section B [0,0,5].

const setup = (src: string, kind: 'template' | 'block' = 'template') => {
  const tree = parseTree(src)
  return { tree, scope: scopeOf(tree, kind)! }
}
const tagAt = (src: string, path: number[]) => {
  const n = nodeAt(parseTree(src), path)
  return n?.kind === 'element' ? n.tag : n ? src.slice(n.start, n.end) : undefined
}
const shape = (nodes: TreeNode[]): unknown[] =>
  nodes.map((n) => (n.kind === 'raw' ? 'raw' : n.children.length ? [n.tag, shape(n.children)] : n.tag))
const text = { tag: 'mj-text', snippet: '<mj-text>New</mj-text>' }
const section = { tag: 'mj-section', snippet: specOf('mj-section')!.snippet }

describe('scopeOf', () => {
  it('is the body of a template, or nothing without one', () => {
    expect(setup(DOC).scope.parent?.tag).toBe('mj-body')
    expect(scopeOf(parseTree('<mjml></mjml>'), 'template')).toBeNull()
  })
  it('is the top level of a block, read the way wrapFragment reads it', () => {
    expect(scopeOf(parseTree('<mj-section></mj-section>'), 'block')).toEqual({ parent: null, tag: 'mj-body' })
    expect(scopeOf(parseTree('<!-- x --><mj-text>a</mj-text>'), 'block')).toEqual({ parent: null, tag: 'mj-column' })
    expect(scopeOf(parseTree(''), 'block')).toEqual({ parent: null, tag: null })
  })
})

describe('placeNew', () => {
  const { tree, scope } = setup(DOC)

  it('puts it right after the selection when the parent takes it', () => {
    expect(placeNew(tree, scope, [0, 0, 3, 0, 0], text)).toMatchObject({ index: 1, select: [0, 0, 3, 0, 1] })
    expect(placeNew(tree, scope, [0, 0, 3, 0, 0], text).parent?.path).toEqual([0, 0, 3, 0])
    // A raw node ({{#if}}) in the body: a section goes right after it.
    expect(placeNew(tree, scope, [0, 0, 2], section).select).toEqual([0, 0, 3])
  })

  it('else inside the selection, at its end', () => {
    expect(placeNew(tree, scope, [0, 0, 3, 1], text).select).toEqual([0, 0, 3, 1, 1])
  })

  it('else after the branch it came from, in the nearest ancestor that takes it', () => {
    // A section, with a text selected: after the text's section.
    expect(placeNew(tree, scope, [0, 0, 3, 0, 0], section)).toMatchObject({ select: [0, 0, 4], snippet: section.snippet })
  })

  it('with nothing selected, at the end of the body', () => {
    expect(placeNew(tree, scope, null, section).select).toEqual([0, 0, 6])
  })

  it('wraps what needs a section and column', () => {
    const p = placeNew(tree, scope, null, text)
    expect(p.select).toEqual([0, 0, 6, 0, 0])
    expect(p.snippet).toBe('<mj-section>\n  <mj-column>\n    <mj-text>New</mj-text>\n  </mj-column>\n</mj-section>')
    // A text with a section selected: after that section, in its own.
    expect(placeNew(tree, scope, [0, 0, 5], text).select).toEqual([0, 0, 6, 0, 0])
    expect(wrappersFor('mj-section', 'mj-text')).toEqual(['mj-column'])
    expect(wrappersFor('mj-body', 'mj-column')).toEqual(['mj-section'])
  })

  it('builds an email from an empty body', () => {
    let src = '<mjml><mj-body></mj-body></mjml>'
    let { tree, scope } = setup(src)
    let edit = insertNew(src, tree, scope, null, text)
    src = edit.src
    expect(src).toBe('<mjml><mj-body>\n  <mj-section>\n    <mj-column>\n      <mj-text>New</mj-text>\n    </mj-column>\n  </mj-section>\n</mj-body></mjml>')
    expect(tagAt(src, edit.select!)).toBe('mj-text')
    ;({ tree, scope } = setup(src))
    edit = insertNew(src, tree, scope, edit.select, { tag: 'mj-button', snippet: '<mj-button href="https://">Button</mj-button>' })
    expect(tagAt(edit.src, edit.select!)).toBe('mj-button')
    expect(edit.select).toEqual([0, 0, 0, 0, 1])
  })

  it('in a block, at the top level', () => {
    const src = '<mj-text>One</mj-text>\n'
    const { tree, scope } = setup(src, 'block')
    const edit = insertNew(src, tree, scope, null, text)
    expect(edit.src).toBe('<mj-text>One</mj-text>\n<mj-text>New</mj-text>\n')
    expect(edit.select).toEqual([1])
    expect(itemOf('<mj-include path="x" />')).toEqual({ tag: 'mj-include', snippet: '<mj-include path="x" />' })
    expect(itemOf('<mj-image src="asset:a.png" />')?.tag).toBe('mj-image')
  })
})

describe('moveStep', () => {
  const { tree, scope } = setup(DOC)
  const step = (path: number[], dir: -1 | 1) => moveStep(DOC, tree, scope, path, dir)

  it('swaps with a neighbour in the same parent', () => {
    const up = step([0, 0, 3, 0, 1], -1)!
    expect(tagAt(up.src, up.select!)).toBe('mj-button')
    expect(up.select).toEqual([0, 0, 3, 0, 0])
    const down = step([0, 0, 3, 0, 0], 1)!
    expect(down.select).toEqual([0, 0, 3, 0, 1])
    expect(tagAt(down.src, [0, 0, 3, 0, 0])).toBe('mj-button')
  })

  it('crosses into the next container that takes it at the edge of its parent', () => {
    // The button, last in column A1: down goes to the top of column A2.
    const down = step([0, 0, 3, 0, 1], 1)!
    expect(down.select).toEqual([0, 0, 3, 1, 0])
    expect(tagAt(down.src, down.select!)).toBe('mj-button')
    // The image, first in column A2: up goes to the end of column A1.
    const up = step([0, 0, 3, 1, 0], -1)!
    expect(up.select).toEqual([0, 0, 3, 0, 2])
    // The image, last in A2: down skips {{/if}} and lands in section B's column.
    expect(step([0, 0, 3, 1, 0], 1)!.select).toEqual([0, 0, 5, 0, 0])
  })

  it('moves a column out into the neighbouring section, and moves raw nodes too', () => {
    const down = step([0, 0, 3, 1], 1)!
    expect(down.select).toEqual([0, 0, 5, 0]) // section B's first column
    expect(shape(parseTree(down.src))[0]).toEqual(['mjml', [['mj-body', ['raw', 'mj-include', 'raw', ['mj-section', [['mj-column', ['mj-text', 'mj-button']]]], 'raw', ['mj-section', [['mj-column', ['mj-image']], ['mj-column', ['mj-text']]]]]]]])
    const ifUp = step([0, 0, 2], -1)!
    expect(ifUp.select).toEqual([0, 0, 1])
  })

  it('stops at the edge of the email', () => {
    expect(step([0, 0, 0], -1)).toBeNull()
    expect(step([0, 0, 5], 1)).toBeNull()
    expect(step([0, 0, 5, 0, 0], 1)).toBeNull()
  })

  it('knows where a moved node lands', () => {
    expect(pathAfterMove([0, 2], [0], 0)).toEqual([0, 0])
    expect(pathAfterMove([0, 2], [0], 4)).toEqual([0, 3])
    expect(pathAfterMove([0, 2], [0, 3], 0)).toEqual([0, 2, 0])
    expect(pathAfterMove([0, 2, 1], [0], 3)).toEqual([0, 3])
  })
})

describe('dropTarget', () => {
  const { tree, scope } = setup(DOC)
  const drag = (path: number[]) => ({ path, tag: (nodeAt(tree, path) as ElementNode).tag ?? null })

  it('drops before, after or inside where the parent takes it', () => {
    expect(dropTarget(tree, scope, drag([0, 0, 3, 0, 0]), [0, 0, 3, 1, 0], 'after')).toMatchObject({ index: 1 })
    expect(dropTarget(tree, scope, drag([0, 0, 3, 0, 0]), [0, 0, 5, 0], 'inside')?.parent?.path).toEqual([0, 0, 5, 0])
    expect(dropTarget(tree, scope, { path: null, tag: 'mj-section' }, 'end', 'after')).toMatchObject({ index: 6 })
  })

  it('refuses what canContain refuses, a node into itself, and drops that change nothing', () => {
    expect(dropTarget(tree, scope, drag([0, 0, 3, 0, 0]), [0, 0, 5], 'after')).toBeNull() // text in the body
    expect(dropTarget(tree, scope, drag([0, 0, 3]), [0, 0, 3, 0], 'inside')).toBeNull()
    expect(dropTarget(tree, scope, drag([0, 0, 3]), [0, 0, 3], 'after')).toBeNull()
    expect(dropTarget(tree, scope, drag([0, 0, 3, 0, 0]), [0, 0, 3, 0, 1], 'before')).toBeNull()
    expect(dropTarget(tree, scope, drag([0, 0, 3, 0, 0]), [0, 0, 3, 0, 0], 'inside')).toBeNull() // not a container
    expect(dropTarget(tree, scope, { path: null, tag: 'mj-text' }, 'end', 'after')).toBeNull()
  })
})

describe('selection', () => {
  const { tree, scope } = setup(DOC)

  it('moves to the next sibling, the previous one, or the parent after a delete', () => {
    expect(selectionAfterRemove(tree, scope, [0, 0, 3, 0, 0])).toEqual([0, 0, 3, 0, 0])
    expect(selectionAfterRemove(tree, scope, [0, 0, 3, 0, 1])).toEqual([0, 0, 3, 0, 0])
    expect(selectionAfterRemove(tree, scope, [0, 0, 3, 1, 0])).toEqual([0, 0, 3, 1])
    expect(selectionAfterRemove(tree, scope, [0, 0, 5])).toEqual([0, 0, 4])
    const after = removeNode(DOC, nodeAt(tree, [0, 0, 3, 0, 0])!)
    expect(tagAt(after, selectionAfterRemove(tree, scope, [0, 0, 3, 0, 0])!)).toBe('mj-button')
  })

  it('follows the code cursor, inside the body only', () => {
    expect(selectionAtOffset(tree, scope, DOC.indexOf('Hello'))).toEqual([0, 0, 3, 0, 0])
    expect(selectionAtOffset(tree, scope, DOC.indexOf('{{#if'))).toEqual([0, 0, 2])
    expect(selectionAtOffset(tree, scope, 1)).toBeNull()
  })

  it('lists the visible rows', () => {
    const rows = visibleRows(scope.parent!.children, new Set(['0.0.3']))
    expect(rows.map((r) => r.level)).toEqual([1, 1, 1, 1, 1, 1, 2, 3])
    expect(rows[3]).toMatchObject({ container: true, expanded: false, posinset: 4, setsize: 6 })
    expect(rows[1].expanded).toBeNull()
  })
})

describe('history', () => {
  it('undoes and redoes, coalescing rapid changes to one field', () => {
    let h = record(emptyHistory, 'a', 'field', 1000)
    h = record(h, 'ab', 'field', 1200) // typing on: one step
    h = record(h, 'abc', 'other', 1300)
    expect(h.past).toEqual(['a', 'abc'])
    h = record(h, 'abcd', 'other', 1300 + COALESCE_MS + 1)
    expect(h.past).toEqual(['a', 'abc', 'abcd'])
    const u = undo(h, 'abcde')!
    expect(u.value).toBe('abcd')
    const r = redo(u.history, u.value)!
    expect(r.value).toBe('abcde')
    expect(undo(emptyHistory, 'x')).toBeNull()
    expect(redo(emptyHistory, 'x')).toBeNull()
    // A change after an undo drops the redo.
    expect(record(u.history, 'abcd', 'x', 9e9).future).toEqual([])
  })
})

describe('preview highlight', () => {
  it('adds the class on the opening tag line, keeping every line number', () => {
    const { tree } = setup(DOC)
    const out = markSelected(DOC, nodeAt(tree, [0, 0, 3, 0, 0]))
    expect(out.split('\n').length).toBe(DOC.split('\n').length)
    expect(out).toContain(`<mj-text mj-class="h1" css-class="${SELECTED_CLASS}">Hello</mj-text>`)
    // An include passes it to its block's outermost elements (assemble); a raw node gets no outline.
    expect(markSelected(DOC, nodeAt(tree, [0, 0, 1]))).toContain(`<mj-include path="header" css-class="${SELECTED_CLASS}" />`)
    expect(markSelected(DOC, nodeAt(tree, [0, 0, 2]))).toBe(DOC)
  })

  it('keeps an existing css-class', () => {
    const src = '<mj-text css-class="eyebrow">a</mj-text>'
    expect(markSelected(src, parseTree(src)[0])).toBe(`<mj-text css-class="eyebrow ${SELECTED_CLASS}">a</mj-text>`)
  })

  it('outlines every element it marks in the compiled email, and only in the preview input', async () => {
    for (const spec of ELEMENTS.filter((e) => e.tag !== 'mj-include' && e.tag !== 'mj-raw')) {
      const mjml = `<mjml><mj-body><mj-section><mj-column>${spec.tag === 'mj-social-element' ? `<mj-social>${spec.snippet}</mj-social>` : spec.snippet}</mj-column></mj-section></mj-body></mjml>`
        .replace(/<mj-section><mj-column>(<mj-(?:section|wrapper|hero)[\s\S]*)<\/mj-column><\/mj-section>/, '$1')
        .replace(/<mj-section><mj-column>(<mj-column[\s\S]*)<\/mj-column><\/mj-section>/, '<mj-section>$1</mj-section>')
        .replace(/<mj-section><mj-column>(<mj-group[\s\S]*)<\/mj-column><\/mj-section>/, '<mj-section>$1</mj-section>')
      const tree = parseTree(mjml)
      const find = (nodes: TreeNode[]): TreeNode | undefined =>
        nodes.flatMap((n) => (n.kind === 'element' ? [n, ...(find(n.children) ? [find(n.children)!] : [])] : [])).find((n) => n.kind === 'element' && n.tag === spec.tag)
      const input = { mjml, brand: null }
      const preview = withBuildMarks(input, 'template', find(tree)!.path)
      expect(input.mjml).toBe(mjml)
      const { html, issues } = await compile(assemble(preview).mjml)
      expect(issues.map((i) => `${spec.tag}: ${i.message}`)).toEqual([])
      expect(html, spec.tag).toMatch(/outline:\s*2px solid #C92A18/i)
    }
  })

  it('puts the rule on the overlay when there is one', () => {
    const out = withBuildMarks({ mjml: '<mj-text>a</mj-text>', brand: { settings: {}, css: '.a{}' }, overlay: { settings: {}, css: '.b{}' } }, 'block', [0])
    expect(out.brand?.css).toBe('.a{}')
    expect(out.overlay?.css).toContain(SELECTED_CLASS)
  })
})

describe('build marks', () => {
  it('gives every element of the outline its path as a class, on its own line', () => {
    const out = withBuildMarks({ mjml: DOC }, 'template', [0, 0, 3, 0, 0]).mjml
    expect(out.split('\n').length).toBe(DOC.split('\n').length)
    expect(out).toContain('<mj-include path="header" css-class="mosso-n-0-0-1" />')
    expect(out).toContain('<mj-section padding="16px 0" css-class="mosso-n-0-0-3">')
    expect(out).toContain(`<mj-text mj-class="h1" css-class="mosso-n-0-0-3-0-0 ${SELECTED_CLASS}">Hello</mj-text>`)
    expect(out).toContain('<mj-image src="asset:a.png" css-class="mosso-n-0-0-3-1-0" />')
    expect(out).toContain('<mj-text css-class="mosso-n-0-0-5-0-0">Second</mj-text>')
    // Every class names the node it sits on, and nothing outside the opening tags moved.
    expect(out.replace(/ css-class="[^"]*"/g, '')).toBe(DOC)
    expect(out).not.toMatch(/<mj-body[^>]*css-class/)
  })

  it('adds the outline rule only with a selection, and leaves the input alone', () => {
    const input = { mjml: DOC, brand: { settings: {}, css: '.a{}' } }
    expect(withBuildMarks(input, 'template', null).brand?.css).toBe('.a{}')
    expect(withBuildMarks(input, 'template', [0, 0, 5]).brand?.css).toContain(SELECTED_CLASS)
    expect(input.mjml).toBe(DOC)
  })

  it('marks a block from its top level', () => {
    expect(withBuildMarks({ mjml: '<mj-text>a</mj-text>\n<mj-button>b</mj-button>' }, 'block', null).mjml).toBe(
      '<mj-text css-class="mosso-n-0">a</mj-text>\n<mj-button css-class="mosso-n-1">b</mj-button>',
    )
  })

  it('finds an included block in the compiled email by the include’s class', async () => {
    const mjml = '<mjml><mj-body><mj-include path="footer" /><mj-section><mj-column><mj-text>Own</mj-text></mj-column></mj-section></mj-body></mjml>'
    const blocks = [
      { slug: 'footer', mjml: '<mj-section css-class="legal"><mj-column><mj-include path="address" /></mj-column></mj-section><mj-raw><!-- raw --></mj-raw>' },
      { slug: 'address', mjml: '<mj-text>12 Harbour Street</mj-text>' },
    ]
    const assembled = assemble({ ...withBuildMarks({ mjml, blocks }, 'template', [0, 0, 0]), keepLines: true })
    expect(assembled.warnings).toEqual([])
    // The block's outermost element only: what is inside it is found through that ancestor.
    expect(assembled.mjml).toContain(`<mj-section css-class="legal mosso-n-0-0-0 ${SELECTED_CLASS}">`)
    expect(assembled.mjml).toContain('<mj-text>12 Harbour Street</mj-text>')
    const { html, issues } = await compile(assembled.mjml)
    expect(issues).toEqual([])
    expect(html).toMatch(/class="legal mosso-n-0-0-0[^"]*"[^>]*outline:\s*2px solid #C92A18/i)
    // An export never carries any of it.
    expect(assemble({ mjml, blocks }).mjml).not.toMatch(/mosso-/)
  })
})

describe('properties', () => {
  const vars = toVariables(resolveSettings({ custom: [{ name: 'accent', value: '#C8873A' }, { name: 'tagline', value: 'Hi' }] }))
  it('offers the brand colours and colour-valued custom variables', () => {
    const names = colorVariables(vars).map((v) => v.name)
    expect(names).toContain('color-primary')
    expect(names).toContain('accent')
    expect(names).not.toContain('tagline')
  })
  it('offers the lengths that suit a field', () => {
    expect(lengthVariables(vars, { name: 'font-size', type: 'size' }).map((v) => v.name)).toEqual(['size-base', 'size-h1', 'size-h2', 'size-h3'])
    expect(lengthVariables(vars, { name: 'padding', type: 'spacing' }).map((v) => v.name)).toEqual(['gutter'])
    expect(lengthVariables(vars, { name: 'border-radius', type: 'size' }).map((v) => v.name)).toEqual(['button-radius'])
  })
  it('reads escaped values and lists attributes the spec does not know', () => {
    expect(readAttr('say &quot;hi&quot; &amp; go')).toBe('say "hi" & go')
    const node = parseTree('<mj-text color="red" data-x="1" align="left">a</mj-text>')[0] as ElementNode
    expect(otherAttributes(node, specOf('mj-text'))).toEqual(['data-x'])
  })
})

describe('sourceReducer', () => {
  it('changes, coalesces by key, undoes and redoes', async () => {
    const { sourceReducer } = await import('.')
    let s = { value: 'a', history: emptyHistory }
    s = sourceReducer(s, { type: 'change', value: 'ab', key: 'f', now: 1 })
    s = sourceReducer(s, { type: 'change', value: 'abc', key: 'f', now: 2 })
    expect(sourceReducer(s, { type: 'change', value: 'abc', now: 3 })).toBe(s)
    s = sourceReducer(s, { type: 'undo' })
    expect(s.value).toBe('a')
    expect(sourceReducer(s, { type: 'undo' })).toBe(s)
    expect(sourceReducer(s, { type: 'redo' }).value).toBe('abc')
  })
})

describe('remove and duplicate', () => {
  it('select the neighbour and the copy', async () => {
    const { removeAt, duplicateAt } = await import('.')
    const { tree, scope } = setup(DOC)
    const removed = removeAt(DOC, tree, scope, [0, 0, 3, 0, 0])!
    expect(tagAt(removed.src, removed.select!)).toBe('mj-button')
    const dup = duplicateAt(DOC, tree, scope, [0, 0, 3, 0, 1])!
    expect(dup.select).toEqual([0, 0, 3, 0, 2])
    expect(tagAt(dup.src, dup.select!)).toBe('mj-button')
    expect(removeAt(DOC, tree, scope, [0, 0])).toBeNull() // the body itself
  })
})

describe('blocks in the palette', () => {
  it('are placed like what they hold', () => {
    expect(blockItem({ slug: 'header', mjml: '<!-- top -->\n<mj-section><mj-column /></mj-section>' })).toEqual({ tag: 'mj-section', snippet: '<mj-include path="header" />' })
    expect(blockItem({ slug: 'mark', mjml: '<mj-text>A</mj-text>' }).tag).toBe('mj-text')
    expect(blockItem({ slug: 'doc', mjml: '<mjml><mj-body><mj-wrapper></mj-wrapper></mj-body></mjml>' }).tag).toBe('mj-wrapper')
    expect(blockItem({ slug: 'odd', mjml: '{{x}}' }).tag).toBe('mj-include')
    expect(itemOf('<mj-include path="./header.mjml" />', [{ slug: 'header', mjml: '<mj-section />' }])).toEqual({ tag: 'mj-section', snippet: '<mj-include path="./header.mjml" />' })
    // A section-level block with a text selected goes after the text's section, not into its column.
    const { tree, scope } = setup(DOC)
    expect(placeNew(tree, scope, [0, 0, 3, 0, 0], blockItem({ slug: 'header', mjml: '<mj-section />' })).select).toEqual([0, 0, 4])
  })
})
