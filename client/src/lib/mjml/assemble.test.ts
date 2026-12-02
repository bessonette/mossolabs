import { describe, expect, it } from 'vitest'
import { assemble, includedSlugs, referencedAssets, wrapFragment } from './assemble'
import { splitCss } from './css'
import { mergeSettings, resolveSettings, resolveVars, toVariables } from './settings'

const doc = (body: string, head = '') => `<mjml>${head}<mj-body>${body}</mj-body></mjml>`
const block = (slug: string, mjml: string) => ({ slug, mjml })

describe('includes', () => {
  it('replaces an include with the block, and blocks inside blocks', () => {
    const { mjml, warnings } = assemble({
      mjml: doc('<mj-include path="header" />\n<mj-include path="./blocks/footer.mjml"></mj-include>'),
      blocks: [
        block('header', '<mj-section><mj-column><mj-include path="logo" /></mj-column></mj-section>'),
        block('logo', '<mj-image src="https://example.com/logo.png" />'),
        block('footer', '<mj-section css-class="footer" />'),
      ],
    })
    expect(warnings).toEqual([])
    expect(mjml).toContain('<mj-column><mj-image src="https://example.com/logo.png" /></mj-column>')
    expect(mjml).toContain('css-class="footer"')
    expect(mjml).not.toContain('mj-include')
  })

  it('reports a missing block, a cycle and an unsupported type with the line of the include', () => {
    const { mjml, warnings } = assemble({
      mjml: doc('\n<mj-include path="nope" />\n<mj-include path="a" />\n<mj-include path="x.css" type="css" />'),
      blocks: [block('a', '<mj-include path="b" />'), block('b', '<mj-include path="a" />')],
    })
    expect(warnings).toEqual([
      { line: 2, message: 'Block "nope" does not exist in this workspace.' },
      { line: 3, message: 'Block "a" includes itself (a → b → a).' },
      { line: 4, message: 'mj-include type="css" is not supported. Include a block by its slug.' },
    ])
    expect(mjml).not.toContain('<mj-include')
  })

  it('leaves a commented-out include alone', () => {
    const { mjml, warnings } = assemble({ mjml: doc('<!-- <mj-include path="nope" /> -->') })
    expect(warnings).toEqual([])
    expect(mjml).toContain('<!-- <mj-include path="nope" /> -->')
  })

  it('takes the body of a block saved as a whole document', () => {
    const { mjml } = assemble({ mjml: doc('<mj-include path="full" />'), blocks: [block('full', doc('<mj-section css-class="x" />', '<mj-head><mj-title>No</mj-title></mj-head>'))] })
    expect(mjml).toContain('<mj-body width="600px" background-color="#F4F4F1"><mj-section css-class="x" /></mj-body>')
    expect(mjml).not.toContain('<mj-title>No')
  })

  it('lists the slugs a source includes', () => {
    expect(includedSlugs('<mj-include path="a"/><!-- <mj-include path="c"/> --><mj-include path="blocks/b.mjml" /><mj-include path="a" />')).toEqual(['a', 'b'])
  })
})

describe('styles', () => {
  const brand = { settings: { colors: { primary: '#0B6E4F' }, type: { h1: 40 }, custom: [{ name: 'accent', value: '#C92A18' }] }, css: '.lead { color: var(--accent); }\n@media (max-width: 480px) { .lead { font-size: 18px !important; } }' }
  const overlay = { settings: { colors: { primary: '#B3001B' }, fonts: { web: [{ name: 'Lora', url: 'https://fonts.example/lora.css' }] } }, css: '.lead { color: #B3001B; }' }

  it('merges the overlay over the brand over the defaults', () => {
    const s = resolveSettings(brand.settings, overlay.settings)
    expect(s.colors.primary).toBe('#B3001B')
    expect(s.colors.link).toBe('#B3001B') // follows primary until set
    expect(s.type).toMatchObject({ h1: 40, h2: 24 })
    expect(toVariables(s)).toMatchObject({ 'size-h1': '40px', accent: '#C92A18', width: '600px', 'line-height': '1.5' })
    expect(mergeSettings({ custom: [{ name: 'a', value: '1' }] }, { custom: [{ name: 'a', value: '2' }] }).custom).toEqual([{ name: 'a', value: '2' }])
  })

  it('puts the generated head first, brand CSS before overlay CSS, at-rules apart', () => {
    const { mjml } = assemble({
      mjml: doc('<mj-section background-color="var(--color-primary)" />', '<mj-head><mj-attributes><mj-text color="#000" /></mj-attributes></mj-head>'),
      brand,
      overlay,
    })
    expect(mjml).toContain('<mj-font name="Lora" href="https://fonts.example/lora.css" />')
    expect(mjml).toContain('<mj-section background-color="#B3001B" />')
    expect(mjml).toContain('<mj-class name="h1" font-family="Helvetica, Arial, sans-serif" font-size="40px" line-height="1.2" />')
    expect(mjml).not.toContain('var(')
    const order = ['<mj-button background-color="#B3001B"', '.lead { color: #C92A18; }', '.lead { color: #B3001B; }', '<mj-style>@media', '<mj-text color="#000" />'].map((s) => mjml.indexOf(s))
    expect(order.every((n) => n > -1)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it('adds a head when there is none, and the body width and colour unless set', () => {
    expect(assemble({ mjml: doc('') }).mjml).toMatch(/^<mjml>\n<mj-head>\n[\s\S]+<\/mj-head><mj-body width="600px" background-color="#F4F4F1">/)
    expect(assemble({ mjml: '<mjml><mj-body width="700px" background-color="#fff"></mj-body></mjml>' }).mjml).toContain('<mj-body width="700px" background-color="#fff">')
  })

  it('adds the subject and preheader unless the email has its own', () => {
    const a = assemble({ mjml: doc(''), subject: 'Beans & <more>', preheader: 'Fresh' }).mjml
    expect(a).toContain('<mj-title>Beans &amp; &lt;more></mj-title>')
    expect(a).toContain('<mj-preview>Fresh</mj-preview>')
    const b = assemble({ mjml: doc('', '<mj-head><mj-title>Mine</mj-title></mj-head>'), subject: 'Theirs' }).mjml
    expect(b).not.toContain('Theirs')
  })

  it('reports an unknown variable and keeps a fallback', () => {
    const { mjml, warnings } = assemble({ mjml: doc('\n<mj-section background-color="var(--nope)" padding="var(--pad, 0 16px)" />') })
    expect(warnings).toEqual([{ line: 2, message: 'var(--nope) is not defined by the brand style or the overlay.' }])
    expect(mjml).toContain('background-color="var(--nope)" padding="0 16px"')
  })

  it('resolves variables that use variables, without looping', () => {
    expect(resolveVars('var(--a)', { a: 'var(--b)', b: 'x' })).toBe('x')
    expect(resolveVars('var(--a)', { a: 'var(--a)' })).toBe('var(--a)')
    expect(resolveVars('var(--f, rgb(0, 0, 0))', {})).toBe('rgb(0, 0, 0)')
  })
})

describe('assets', () => {
  const assets = [{ name: 'hero.png', url: 'https://img.example/a?x=1&y=2' }]

  it('resolves asset: in attributes, block content and CSS, and nowhere else', () => {
    const { mjml, warnings } = assemble({
      mjml: doc('<mj-image src="asset:hero.png" />\n<mj-include path="b" /><mj-text>Write asset:hero.png in a src.</mj-text>'),
      blocks: [block('b', "<mj-section background-url='asset:hero.png' />")],
      brand: { settings: {}, css: '.x { background: url(asset:hero.png); }' },
      assets,
    })
    expect(warnings).toEqual([])
    expect(mjml).toContain('<mj-image src="https://img.example/a?x=1&amp;y=2" />')
    expect(mjml).toContain("background-url='https://img.example/a?x=1&amp;y=2'")
    expect(mjml).toContain('url(https://img.example/a?x=1&amp;y=2)')
    expect(mjml).toContain('Write asset:hero.png in a src.')
  })

  it('reports an image the workspace does not have, with its line', () => {
    const { mjml, warnings } = assemble({ mjml: doc('\n<mj-image src="asset:nope.jpg" />'), assets })
    expect(warnings).toEqual([{ line: 2, message: 'Image "nope.jpg" is not in this workspace\'s images.' }])
    expect(mjml).toContain('src="asset:nope.jpg"')
  })

  it('lists the images a source refers to', () => {
    expect(referencedAssets('<a src="asset:a.png" b=\'asset:b.jpg\' /> asset:c.png url( asset:a.png)')).toEqual(['a.png', 'b.jpg'])
  })
})

describe('keepLines', () => {
  it('keeps every source line where it was', () => {
    const source = '<mjml>\n  <mj-head>\n  </mj-head>\n  <mj-body>\n    <mj-include path="two-lines" />\n    <mj-bogus />\n  </mj-body>\n</mjml>'
    const { mjml } = assemble({ mjml: source, blocks: [block('two-lines', '<mj-section>\n</mj-section>')], brand: { settings: {}, css: 'a {\n}\n' }, keepLines: true })
    const out = mjml.split('\n')
    expect(out).toHaveLength(source.split('\n').length)
    expect(out[5]).toBe('    <mj-bogus />')
    expect(out[4]).toBe('    <mj-section> </mj-section>')
  })
})

describe('fragments', () => {
  it('wraps a block so it can be previewed on its own', () => {
    expect(wrapFragment('<mj-text>Hi</mj-text>')).toBe('<mjml><mj-body><mj-section><mj-column><mj-text>Hi</mj-text></mj-column></mj-section></mj-body></mjml>')
    expect(wrapFragment('<!-- c -->\n<mj-section />')).toBe('<mjml><mj-body><!-- c -->\n<mj-section /></mj-body></mjml>')
    expect(wrapFragment('<mjml></mjml>')).toBe('<mjml></mjml>')
  })
})

describe('splitCss', () => {
  it('separates at-rules from inlinable rules', () => {
    const { inline, rest } = splitCss('/* c */ @import url("x;y.css");\n.a { color: red }\n@media (max-width:1px) { .a { color: blue } }\n.b::after { content: "}" }')
    expect(inline).toBe('.a { color: red }\n.b::after { content: "}" }')
    expect(rest).toBe('@import url("x;y.css");\n@media (max-width:1px) { .a { color: blue } }')
  })
})
