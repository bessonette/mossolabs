import { describe, expect, it } from 'vitest'
import { assemble } from './assemble'
import { compile } from './compile'
import { ELEMENTS, canContain, describeNode, isContainer, specOf } from './catalog'
import { parseTree, type ElementNode } from './tree'

describe('catalog', () => {
  it('says what may go where', () => {
    expect(canContain('mj-body', 'mj-section')).toBe(true)
    expect(canContain('mj-body', 'mj-text')).toBe(false)
    expect(canContain('mj-column', 'mj-text')).toBe(true)
    expect(canContain('mj-column', 'mj-section')).toBe(false)
    expect(canContain('mj-section', 'mj-include')).toBe(true)
    expect(canContain(null, 'mj-text')).toBe(true) // the top of a block
    expect(canContain('mj-column', null)).toBe(true) // a raw node
    expect(canContain('mj-column', 'mj-carousel')).toBe(true) // unknown: not policed
    expect(canContain('mjml', 'mj-section')).toBe(false)
  })

  it('knows containers from leaves', () => {
    const [section, text, include, unknown] = parseTree('<mj-section></mj-section><mj-text>a</mj-text><mj-include path="x" /><mj-carousel></mj-carousel>')
    expect([section, text, include, unknown].map(isContainer)).toEqual([true, false, false, true])
  })

  it('describes nodes for the outline', () => {
    const src = '<mj-text mj-class="h1">Hello <b>there</b>&nbsp;you</mj-text><mj-image src="asset:hero.jpg" /><mj-include path="footer" /><!-- note -->{{#if x}}<mj-carousel css-class="c" />'
    expect(parseTree(src).map((n) => describeNode(src, n))).toEqual([
      { label: 'Text', detail: 'Hello there you' },
      { label: 'Image', detail: 'hero.jpg' },
      { label: 'Block', detail: 'footer' },
      { label: 'Comment', detail: 'note' },
      { label: 'Text', detail: '{{#if x}}' },
      { label: 'mj-carousel', detail: 'c' },
    ])
  })

  it('every snippet is valid MJML where it says it goes, and every field is a real attribute', async () => {
    const wrap: Record<string, (s: string) => string> = {
      'mj-body': (s) => s,
      'mj-wrapper': (s) => `<mj-wrapper>${s}</mj-wrapper>`,
      'mj-section': (s) => `<mj-section>${s}</mj-section>`,
      'mj-group': (s) => `<mj-section><mj-group>${s}</mj-group></mj-section>`,
      'mj-column': (s) => `<mj-section><mj-column>${s}</mj-column></mj-section>`,
      'mj-hero': (s) => `<mj-hero>${s}</mj-hero>`,
      'mj-social': (s) => `<mj-section><mj-column><mj-social>${s}</mj-social></mj-column></mj-section>`,
    }
    for (const spec of ELEMENTS.filter((e) => e.tag !== 'mj-include')) {
      // The snippet, with every field set to something, so an attribute MJML rejects shows up.
      const node = parseTree(spec.snippet)[0] as ElementNode
      const sample = (type: string, options?: readonly string[]) =>
        options?.[0] ?? { color: '#000000', size: '10px', spacing: '10px', url: 'https://example.com', image: 'https://example.com/a.png', align: 'center', class: 'h1', text: 'x', block: 'x', select: 'x' }[type]!
      const attrs = spec.fields.filter((f) => f.name !== 'mj-class').map((f) => `${f.name}="${f.name === 'line-height' ? '1.5' : f.name === 'background-position' ? 'center center' : sample(f.type, f.options)}"`).join(' ')
      const withAttrs = spec.snippet.replace(new RegExp(`^<${spec.tag}[^>]*?(\\s*/?>)`), `<${spec.tag} ${attrs}$1`)
      expect(node.tag).toBe(spec.tag)
      for (const parent of spec.parents) {
        const { issues } = await compile(assemble({ mjml: `<mjml><mj-body>${wrap[parent](withAttrs)}</mj-body></mjml>` }).mjml)
        expect(issues.map((i) => `${spec.tag} in ${parent}: ${i.message}`)).toEqual([])
      }
      expect(specOf(spec.tag)).toBe(spec)
    }
  })
})
