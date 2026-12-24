import { describe, expect, it } from 'vitest'
import { assemble, includedSlugs, referencedAssets, referencedCountdowns, wrapFragment } from './assemble'
import { splitCss } from './css'
import { mergeSettings, resolveSettings, resolveVars, toVariables } from './settings'
import { blockParameters, unsetVariables, variableUses } from './variables'
import { tagLinks, tagUrl } from './utm'

const doc = (body: string, head = '') => `<mjml>${head}<mj-body>${body}</mj-body></mjml>`
const block = (slug: string, mjml: string) => ({ slug, mjml })

describe('includes', () => {
  it('gives an include’s css-class to the block’s outermost elements, and never as a parameter', () => {
    const blocks = [
      block('footer', '<mj-section css-class="legal"><mj-column><mj-text>var(--css-class, none)</mj-text></mj-column></mj-section>\n<mj-raw><hr></mj-raw>\n<mj-section />'),
    ]
    const out = assemble({ mjml: doc('<mj-include path="footer" css-class="wide" />'), blocks })
    expect(out.warnings).toEqual([])
    expect(out.mjml).toContain('<mj-section css-class="legal wide"><mj-column><mj-text>none</mj-text>')
    expect(out.mjml).toContain('<mj-raw><hr></mj-raw>')
    expect(out.mjml).toContain('<mj-section css-class="wide" />')
    // On one line with keepLines, like the rest of an include.
    expect(assemble({ mjml: doc('<mj-include path="footer" css-class="wide" />'), blocks, keepLines: true }).mjml.split('\n')).toHaveLength(1)
  })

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
      { line: 2, message: 'Block "nope" does not exist for this client.' },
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
    expect(warnings).toEqual([{ line: 2, message: "var(--nope) is not set by the email's variables, the brand style or the overlay.", variable: 'nope' }])
    expect(mjml).toContain('background-color="var(--nope)" padding="0 16px"')
  })

  it('resolves variables that use variables, without looping', () => {
    expect(resolveVars('var(--a)', { a: 'var(--b)', b: 'x' })).toBe('x')
    expect(resolveVars('var(--a)', { a: 'var(--a)' })).toBe('var(--a)')
    expect(resolveVars('var(--f, rgb(0, 0, 0))', {})).toBe('rgb(0, 0, 0)')
  })
})

describe('email variables', () => {
  const blocks = [
    block('cta', '<mj-button href="var(--cta-url)">var(--cta-label, Shop now)</mj-button>'),
    block('footer', '<mj-section><mj-column><mj-include path="legal" /></mj-column></mj-section>'),
    block('legal', '<mj-text><a href="var(--unsubscribe-url)">Unsubscribe</a></mj-text>'),
    block('unused', '<mj-text>var(--never)</mj-text>'),
  ]
  const email = doc('\n<mj-text><a href="var(--cta-url)">Read</a></mj-text>\n<mj-include path="cta" />\n<mj-include path="footer" />')

  it('sets a value once for the email and every block it includes', () => {
    const { mjml, warnings } = assemble({
      mjml: email,
      blocks,
      variables: [{ name: 'cta-url', value: 'https://shop.example/sale?utm=dec&x=1' }, { name: 'unsubscribe-url', value: '{{unsubscribe}}' }],
    })
    expect(warnings).toEqual([])
    expect(mjml.match(/href="https:\/\/shop\.example\/sale\?utm=dec&x=1"/g)).toHaveLength(2)
    expect(mjml).toContain('>Shop now</mj-button>')
    expect(mjml).toContain('href="{{unsubscribe}}"')
  })

  it('wins over the brand style and the overlay', () => {
    const brand = { settings: { colors: { primary: '#111111' }, custom: [{ name: 'accent', value: '#aaaaaa' }] }, css: '' }
    const { mjml } = assemble({
      mjml: doc('<mj-section background-color="var(--accent)" border="1px solid var(--color-primary)" />'),
      brand,
      variables: [{ name: 'accent', value: '#bbbbbb' }, { name: 'color-primary', value: '#222222' }],
    })
    expect(mjml).toContain('background-color="#bbbbbb" border="1px solid #222222"')
    // The style's own defaults follow too: the email's value is the variable's value everywhere.
    expect(mjml).toContain('<mj-button background-color="#222222"')
  })

  it('names the block that needs a variable nothing sets, on the line of its include', () => {
    const { warnings } = assemble({ mjml: email, blocks, keepLines: true })
    expect(warnings).toEqual([
      { line: 2, variable: 'cta-url', message: "var(--cta-url) is not set by the email's variables, the brand style or the overlay." },
      {
        line: 4,
        variable: 'unsubscribe-url',
        message: 'Block "legal" uses var(--unsubscribe-url), which is not set. Add it to the email\'s variables, pass it on the include (unsubscribe-url="…"), or give it a fallback in the block: var(--unsubscribe-url, …).',
      },
    ])
  })

  it('lists what an email asks for, through its blocks, and what is still unset', () => {
    const uses = variableUses(email, blocks)
    expect(uses).toEqual([
      { name: 'cta-url', inEmail: 1, blocks: ['cta'], fallback: false },
      { name: 'cta-label', inEmail: 0, blocks: ['cta'], fallback: true },
      { name: 'unsubscribe-url', inEmail: 0, blocks: ['legal'], fallback: false },
    ])
    expect(unsetVariables(uses, [{ name: 'cta-url', value: '' }], {}).map((u) => u.name)).toEqual(['unsubscribe-url'])
    expect(unsetVariables(uses, [], { 'cta-url': 'x', 'unsubscribe-url': 'y' })).toEqual([])
  })

  it('does not take a longer name for a shorter one', () => {
    const { warnings } = assemble({ mjml: doc('\n<mj-text>var(--cta-url)</mj-text>\n<mj-text>var(--cta)</mj-text>'), variables: [{ name: 'cta-url', value: 'x' }] })
    expect(warnings.map((w) => [w.variable, w.line])).toEqual([['cta', 3]])
  })
})

describe('block parameters', () => {
  const blocks = [
    block('cta', '<mj-button href="var(--cta-url)" background-color="var(--color-primary)">var(--cta-label, Shop now)</mj-button>'),
    block('pair', '<mj-include path="cta" cta-label="Inner" />\n<mj-include path="cta" />'),
  ]

  it('gives one use of a block its own values, so a block can be used twice', () => {
    const { mjml, warnings } = assemble({
      mjml: doc('<mj-include path="cta" cta-url="https://a.example/?x=1&amp;y=2" cta-label="First" />\n<mj-include path="cta" cta-url=\'https://b.example\' />'),
      blocks,
    })
    expect(warnings).toEqual([])
    expect(mjml).toContain('<mj-button href="https://a.example/?x=1&amp;y=2" background-color="#1A1A1A">First</mj-button>')
    expect(mjml).toContain('<mj-button href="https://b.example" background-color="#1A1A1A">Shop now</mj-button>')
  })

  it('reaches the blocks inside the block, where an inner include still wins; a value can be a variable', () => {
    const { mjml, warnings } = assemble({
      mjml: doc('<mj-include path="pair" cta-url="var(--home)" cta-label="Outer" />'),
      blocks,
      variables: [{ name: 'home', value: 'https://home.example' }],
    })
    expect(warnings).toEqual([])
    expect(mjml).toContain('href="https://home.example" background-color="#1A1A1A">Inner</mj-button>')
    expect(mjml).toContain('href="https://home.example" background-color="#1A1A1A">Outer</mj-button>')
  })

  it('warns only about the use that gets no value, on its line', () => {
    const { warnings } = assemble({ mjml: doc('\n<mj-include path="cta" cta-url="x" />\n<mj-include path="cta" />'), blocks, keepLines: true })
    expect(warnings.map((w) => [w.variable, w.line])).toEqual([['cta-url', 3]])
    expect(warnings[0].message).toContain('pass it on the include (cta-url="…")')
  })

  it('does not count a passed parameter as something the email still has to set', () => {
    expect(variableUses(doc('<mj-include path="cta" cta-url="x" />'), blocks).map((u) => u.name)).toEqual(['color-primary', 'cta-label'])
    expect(unsetVariables(variableUses(doc('<mj-include path="pair" />'), blocks), [], { 'color-primary': '#000' }).map((u) => u.name)).toEqual(['cta-url'])
  })

  it('lists the parameters a block takes: what it uses that the styles do not define', () => {
    expect(blockParameters(blocks[1].mjml, blocks, { 'color-primary': '#000' })).toEqual([
      { name: 'cta-url', inEmail: 0, blocks: ['cta'], fallback: false },
      { name: 'cta-label', inEmail: 0, blocks: ['cta'], fallback: true },
    ])
  })

  it('ignores path, type and names that are not variable names', () => {
    const { mjml } = assemble({ mjml: doc('<mj-include path="cta" Path2="x" css-inline="inline" cta_url="no" />'), blocks })
    expect(mjml).toContain('href="var(--cta-url)"')
  })
})

describe('utm', () => {
  const utm = { source: 'newsletter', medium: 'email', campaign: 'winter roast & more', term: '', content: null }

  it('adds the parameters a link does not have, before its fragment', () => {
    expect(tagUrl('https://a.example', utm)).toBe('https://a.example?utm_source=newsletter&utm_medium=email&utm_campaign=winter%20roast%20%26%20more')
    expect(tagUrl('https://a.example/p?x=1#top', { source: 's' })).toBe('https://a.example/p?x=1&utm_source=s#top')
    expect(tagUrl('https://a.example/?utm_source=own', { source: 's', medium: 'm' })).toBe('https://a.example/?utm_source=own&utm_medium=m')
    expect(tagUrl('https://a.example/?a=1&amp;b=2', { source: 's' }, '&amp;')).toBe('https://a.example/?a=1&amp;b=2&amp;utm_source=s')
    expect(tagUrl('https://a.example/?id={{ id }}', { campaign: '{{ campaign }}' })).toBe('https://a.example/?id={{ id }}&utm_campaign={{%20campaign%20}}')
  })

  it('leaves alone what is not a web link', () => {
    for (const url of ['mailto:a@b.example', 'tel:+47', '#top', '{{ unsubscribe }}', '*|UNSUB|*', 'var(--x)', '']) expect(tagUrl(url, utm)).toBe(url)
    expect(tagUrl('https://a.example', {})).toBe('https://a.example')
  })

  it('tags the links of the body, from blocks and variables too, and never the head', () => {
    const { mjml } = assemble({
      mjml: doc('<mj-text><a href=\'https://a.example\'>A</a> <a href="mailto:x@a.example">M</a></mj-text><mj-include path="cta" />', '<mj-head><mj-font name="Lora" href="https://fonts.example/lora.css" /></mj-head>'),
      blocks: [block('cta', '<mj-button href="var(--cta-url)">Go</mj-button>')],
      variables: [{ name: 'cta-url', value: 'https://b.example/?x=1' }],
      utm: { source: 'news', medium: 'email' },
    })
    expect(mjml).toContain("href='https://a.example?utm_source=news&amp;utm_medium=email'")
    expect(mjml).toContain('href="https://b.example/?x=1&amp;utm_source=news&amp;utm_medium=email"')
    expect(mjml).toContain('href="mailto:x@a.example"')
    expect(mjml).toContain('href="https://fonts.example/lora.css"')
    expect(tagLinks('<mj-text><a href="https://a.example">A</a></mj-text>', utm)).not.toContain('utm_')
  })

  it('compiles to links a browser reads back whole', async () => {
    const { compile } = await import('./compile')
    const { extractLinks } = await import('./html')
    const { mjml } = assemble({ mjml: doc('<mj-section><mj-column><mj-button href="https://a.example/?x=1">Go</mj-button></mj-column></mj-section>'), utm: { source: 'news', campaign: 'a b' } })
    expect(extractLinks((await compile(mjml)).html)[0].href).toBe('https://a.example/?x=1&utm_source=news&utm_campaign=a%20b')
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
    expect(warnings).toEqual([{ line: 2, message: 'Image "nope.jpg" is not among this client\'s images.' }])
    expect(mjml).toContain('src="asset:nope.jpg"')
  })

  it('lists the images a source refers to', () => {
    expect(referencedAssets('<a src="asset:a.png" b=\'asset:b.jpg\' /> asset:c.png url( asset:a.png)')).toEqual(['a.png', 'b.jpg'])
  })
})

describe('countdowns', () => {
  const countdowns = [
    { slug: 'winter-sale', url: 'https://api.example/c/abc.gif?preview=1' },
    { slug: 'welcome', url: null },
  ]

  it('resolves countdown: in attributes and blocks, and nowhere else', () => {
    const { mjml, warnings } = assemble({
      mjml: doc('<mj-image src="countdown:winter-sale" />\n<mj-include path="b" /><mj-text>See countdown:winter-sale.</mj-text>'),
      blocks: [block('b', "<mj-section background-url='countdown:winter-sale' />")],
      countdowns,
    })
    expect(warnings).toEqual([])
    expect(mjml).toContain('<mj-image src="https://api.example/c/abc.gif?preview=1" />')
    expect(mjml).toContain("background-url='https://api.example/c/abc.gif?preview=1'")
    expect(mjml).toContain('See countdown:winter-sale.')
  })

  it('reports an unknown countdown and an evergreen one, with their lines', () => {
    const { mjml, warnings } = assemble({ mjml: doc('\n<mj-image src="countdown:nope" />\n<mj-image src="countdown:welcome" />'), countdowns })
    expect(warnings).toEqual([
      { line: 2, message: 'Countdown "nope" is not among this client\'s countdowns.' },
      { line: 3, message: 'Countdown "welcome" counts from each visitor\'s first view, which an email cannot know. Use a countdown to a deadline.' },
    ])
    expect(mjml).toContain('src="countdown:nope"')
    expect(mjml).toContain('src="countdown:welcome"')
  })

  it('lists the countdowns a source refers to', () => {
    expect(referencedCountdowns('<a src="countdown:a" b=\'countdown:b-2\' /> countdown:c src="countdown:a"')).toEqual(['a', 'b-2'])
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
