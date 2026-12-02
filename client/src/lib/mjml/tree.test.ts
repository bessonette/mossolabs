import { describe, expect, it } from 'vitest'
import {
  duplicateNode, findTag, getAttr, insertNode, moveNode, nodeAt, nodeAtOffset, parseTree, removeNode, setAttribute, setContent,
  type ElementNode, type TreeNode,
} from './tree'

const DOC = `<mjml>
  <mj-body>
    <!-- header -->
    <mj-include path="header" />
    {{#if vip}}
    <mj-section padding="16px 0" css-class='hero'>
      <mj-column>
        <mj-text mj-class="h1">Hello <b>you</b> & <mj-fake></mj-text>
        <mj-button href="https://example.com?a=1&b=2">Go</mj-button>
      </mj-column>
      <mj-column />
    </mj-section>
    {{/if}}
  </mj-body>
</mjml>
`

const shape = (nodes: TreeNode[]): unknown[] =>
  nodes.map((n) => (n.kind === 'raw' ? n.what : n.children.length ? [n.tag, shape(n.children)] : n.tag))
const body = (src: string) => findTag(parseTree(src), 'mj-body')!
const el = (src: string, ...path: number[]) => nodeAt(parseTree(src), path) as ElementNode
const text = (src: string, n: TreeNode) => src.slice(n.start, n.end)

describe('parseTree', () => {
  it('reads elements, keeps comments and stray text as raw nodes, and does not look inside content tags', () => {
    const tree = parseTree(DOC)
    expect(shape(tree)).toEqual([
      ['mjml', [['mj-body', ['comment', 'mj-include', 'text', ['mj-section', [['mj-column', ['mj-text', 'mj-button']], 'mj-column']], 'text']]]],
    ])
    const b = body(DOC)
    expect(text(DOC, b.children[2])).toBe('{{#if vip}}')
    expect(text(DOC, b.children[0])).toBe('<!-- header -->')
    const section = b.children[3] as ElementNode
    expect(section.path).toEqual([0, 0, 3])
    expect(section.attrs.map((a) => [a.name, a.value])).toEqual([['padding', '16px 0'], ['css-class', 'hero']])
    const mjText = el(DOC, 0, 0, 3, 0, 0)
    expect(DOC.slice(mjText.content!.start, mjText.content!.end)).toBe('Hello <b>you</b> & <mj-fake>')
    expect(getAttr(el(DOC, 0, 0, 3, 0, 1), 'href')).toBe('https://example.com?a=1&b=2')
    expect(el(DOC, 0, 0, 3, 1).selfClosing).toBe(true)
    expect(text(DOC, section).startsWith('<mj-section')).toBe(true)
    expect(text(DOC, section).endsWith('</mj-section>')).toBe(true)
  })

  it('never throws on broken markup', () => {
    for (const src of ['', '<', '<mj-section', '<mj-section><mj-column>', '</mj-x><mj-text>a', '<mj-a b="c', '<mj-a b=c d>', 'just text', '<!-- open', '<mj-body></mj-section></mj-body>']) {
      expect(() => parseTree(src)).not.toThrow()
    }
    // Unclosed elements end where their parent does.
    const tree = parseTree('<mj-section><mj-column><mj-divider></mj-section><mj-section />')
    expect(shape(tree)).toEqual([['mj-section', [['mj-column', ['mj-divider']]]], 'mj-section'])
    expect(parseTree('<mj-a b=c d>')[0]).toMatchObject({ attrs: [{ name: 'b', value: 'c' }, { name: 'd', value: '' }] })
  })

  it('finds the node under a cursor', () => {
    expect((nodeAtOffset(parseTree(DOC), DOC.indexOf('Hello')) as ElementNode).tag).toBe('mj-text')
    expect((nodeAtOffset(parseTree(DOC), DOC.indexOf('padding=')) as ElementNode).tag).toBe('mj-section')
  })
})

describe('setAttribute', () => {
  it('changes, adds and removes without touching anything else', () => {
    const section = () => el(src, 0, 0, 3)
    let src = setAttribute(DOC, el(DOC, 0, 0, 3), 'padding', '0')
    expect(src).toBe(DOC.replace('padding="16px 0"', 'padding="0"'))
    src = setAttribute(src, section(), 'background-color', 'var(--color-primary)')
    expect(src).toContain(`<mj-section padding="0" css-class='hero' background-color="var(--color-primary)">`)
    src = setAttribute(src, section(), 'css-class', "it's")
    expect(src).toContain("css-class='it&#39;s'")
    src = setAttribute(src, section(), 'padding', null)
    src = setAttribute(src, section(), 'nope', null)
    expect(src).toContain(`<mj-section css-class='it&#39;s' background-color="var(--color-primary)">`)
    // Everything outside that tag is byte for byte the same.
    expect(src.replace(/<mj-section[^>]*>/, '')).toBe(DOC.replace(/<mj-section[^>]*>/, ''))
  })

  it('adds to a tag with no attributes, self-closing or not, and escapes quotes', () => {
    expect(setAttribute('<mj-column />', el('<mj-column />', 0), 'width', '50%')).toBe('<mj-column width="50%" />')
    expect(setAttribute('<mj-text>a</mj-text>', el('<mj-text>a</mj-text>', 0), 'title', 'say "hi" & go')).toBe('<mj-text title="say &quot;hi&quot; &amp; go">a</mj-text>')
    expect(setAttribute('<mj-a b=c>', el('<mj-a b=c>', 0), 'b', 'd e')).toBe('<mj-a b="d e">')
  })
})

describe('setContent', () => {
  it('replaces the inside of a content tag', () => {
    const src = setContent(DOC, el(DOC, 0, 0, 3, 0, 1), 'Order <i>now</i>')
    expect(src).toBe(DOC.replace('>Go<', '>Order <i>now</i><'))
    expect(setContent('<mj-text />', el('<mj-text />', 0), 'Hi')).toBe('<mj-text>Hi</mj-text>')
  })
})

describe('insert, remove, duplicate, move', () => {
  const SIMPLE = `<mj-body>
  <mj-section>
    <mj-column>
      <mj-text>One</mj-text>
      <mj-text>Two</mj-text>
    </mj-column>
  </mj-section>
  <mj-section css-class="b" />
</mj-body>
`
  const column = (src: string) => el(src, 0, 0, 0)

  it('inserts with the indentation of its new siblings', () => {
    const tree = parseTree(SIMPLE)
    const snippet = '<mj-image\n  src="asset:hero.png"\n/>'
    expect(insertNode(SIMPLE, tree, column(SIMPLE), 1, snippet)).toBe(
      SIMPLE.replace('      <mj-text>Two', '      <mj-image\n        src="asset:hero.png"\n      />\n      <mj-text>Two'),
    )
    expect(insertNode(SIMPLE, tree, column(SIMPLE), 99, '<mj-divider />')).toBe(
      SIMPLE.replace('    </mj-column>', '      <mj-divider />\n    </mj-column>'),
    )
  })

  it('opens up a self-closing or empty parent', () => {
    const tree = parseTree(SIMPLE)
    expect(insertNode(SIMPLE, tree, el(SIMPLE, 0, 1), 0, '<mj-column />')).toBe(
      SIMPLE.replace('  <mj-section css-class="b" />', '  <mj-section css-class="b">\n    <mj-column />\n  </mj-section>'),
    )
    const empty = '<mj-column></mj-column>'
    expect(insertNode(empty, parseTree(empty), el(empty, 0), 0, '<mj-spacer />')).toBe('<mj-column>\n  <mj-spacer />\n</mj-column>')
    expect(insertNode('', [], null, 0, '<mj-section />')).toBe('<mj-section />\n')
  })

  it('removes a node with its line, or just its text when it shares one', () => {
    expect(removeNode(SIMPLE, el(SIMPLE, 0, 0, 0, 0))).toBe(SIMPLE.replace('      <mj-text>One</mj-text>\n', ''))
    const inline = '<mj-column><mj-spacer /><mj-divider /></mj-column>'
    expect(removeNode(inline, el(inline, 0, 0))).toBe('<mj-column><mj-divider /></mj-column>')
  })

  it('duplicates right after the original', () => {
    const out = duplicateNode(SIMPLE, parseTree(SIMPLE), el(SIMPLE, 0, 0, 0, 0))
    expect(out).toBe(SIMPLE.replace('      <mj-text>One</mj-text>\n', '      <mj-text>One</mj-text>\n      <mj-text>One</mj-text>\n'))
  })

  it('moves within a parent and across parents, re-indenting', () => {
    const tree = parseTree(SIMPLE)
    // Two before One.
    expect(moveNode(SIMPLE, tree, el(SIMPLE, 0, 0, 0, 1), column(SIMPLE), 0)).toBe(
      SIMPLE.replace('      <mj-text>One</mj-text>\n      <mj-text>Two</mj-text>', '      <mj-text>Two</mj-text>\n      <mj-text>One</mj-text>'),
    )
    // One to the end.
    expect(moveNode(SIMPLE, tree, el(SIMPLE, 0, 0, 0, 0), column(SIMPLE), 2)).toBe(
      SIMPLE.replace('      <mj-text>One</mj-text>\n      <mj-text>Two</mj-text>', '      <mj-text>Two</mj-text>\n      <mj-text>One</mj-text>'),
    )
    // The whole first section after the second.
    const swapped = moveNode(SIMPLE, tree, el(SIMPLE, 0, 0), el(SIMPLE, 0), 2)
    expect(shape(parseTree(swapped))).toEqual([['mj-body', ['mj-section', ['mj-section', [['mj-column', ['mj-text', 'mj-text']]]]]]])
    expect(swapped.endsWith('  </mj-section>\n</mj-body>\n')).toBe(true)
    // The column into the empty section: deeper content keeps its relative indentation.
    const into = moveNode(SIMPLE, tree, column(SIMPLE), el(SIMPLE, 0, 1), 0)
    expect(into).toBe(`<mj-body>
  <mj-section>
  </mj-section>
  <mj-section css-class="b">
    <mj-column>
      <mj-text>One</mj-text>
      <mj-text>Two</mj-text>
    </mj-column>
  </mj-section>
</mj-body>
`)
  })

  it('refuses moves that change nothing or put a node inside itself', () => {
    const tree = parseTree(SIMPLE)
    expect(moveNode(SIMPLE, tree, el(SIMPLE, 0, 0, 0, 0), column(SIMPLE), 0)).toBe(SIMPLE)
    expect(moveNode(SIMPLE, tree, el(SIMPLE, 0, 0, 0, 0), column(SIMPLE), 1)).toBe(SIMPLE)
    expect(moveNode(SIMPLE, tree, el(SIMPLE, 0, 0), column(SIMPLE), 0)).toBe(SIMPLE)
  })

  it('moves raw nodes (ESP conditionals) like anything else, and leaves the rest alone', () => {
    const b = body(DOC)
    const out = moveNode(DOC, parseTree(DOC), b.children[2], b, 0)
    expect(out).toBe(DOC.replace('    <!-- header -->\n    <mj-include path="header" />\n    {{#if vip}}\n', '    {{#if vip}}\n    <!-- header -->\n    <mj-include path="header" />\n'))
  })
})
