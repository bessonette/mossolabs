import { describe, expect, it } from 'vitest'
import { assemble } from './assemble'
import { compile } from './compile'
import { decodeEntities, extractImages, extractLinks, htmlFragment, htmlToText, tokenizeHtml } from './html'

const EMAIL = `<mjml>
  <mj-head><mj-style>@media (max-width: 480px) { .hide { display: none !important; } }</mj-style></mj-head>
  <mj-body>
    <mj-section>
      <mj-column>
        <mj-image src="https://img.example/hero.jpg" alt="A bag of beans" href="https://shop.example/roast" />
        <mj-text><h1>Winter roast</h1><p>Dark chocolate &amp; orange peel.<br />Roasted until 23&nbsp;December.</p></mj-text>
        <mj-text><ul><li>Whole bean</li><li>Ground <a href="https://shop.example/grind?a=1&amp;b=2">how we grind</a></li></ul></mj-text>
        <mj-button href="https://shop.example/roast">Order the roast</mj-button>
        <mj-divider />
        <mj-text>Questions? <a href="mailto:hello@shop.example">hello@shop.example</a> or <a href="https://shop.example">https://shop.example/</a>. <a href="{{unsubscribe}}">Unsubscribe</a> <a>nowhere</a></mj-text>
        <mj-image src="https://img.example/pixel.gif" />
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>`

const compiled = async () => (await compile(assemble({ mjml: EMAIL, subject: 'Back in stock', preheader: 'Only until Christmas' }).mjml)).html

describe('tokenizeHtml', () => {
  it('reads tags, attributes, text and comments, and never throws on a mess', () => {
    expect(tokenizeHtml('<a HREF="x?a=1&amp;b=2" data-x=y hidden>1 &lt; 2</a><!-- c --><br/>')).toEqual([
      { type: 'open', tag: 'a', attrs: { href: 'x?a=1&b=2', 'data-x': 'y', hidden: '' }, selfClosing: false },
      { type: 'text', text: '1 < 2' },
      { type: 'close', tag: 'a' },
      { type: 'comment', text: ' c ' },
      { type: 'open', tag: 'br', attrs: {}, selfClosing: true },
    ])
    expect(tokenizeHtml('<style>a > b { c: "<x>" }</style>').map((t) => t.type)).toEqual(['open', 'text', 'close'])
    expect(() => tokenizeHtml('<<a <b c="d <!-- </ > &#xZZ; <')).not.toThrow()
    expect(decodeEntities('&copy; &#8212; &#x41; &nope; &amp;amp;')).toBe('© — A &nope; &amp;')
  })
})

describe('htmlFragment', () => {
  it('drops html, head and body and keeps the styles the email needs', async () => {
    const html = await compiled()
    const fragment = htmlFragment(html)
    expect(fragment).not.toMatch(/<!doctype|<html|<\/html>|<head|<\/head>|<body|<\/body>|<title|<meta/i)
    // MJML's own rules, the email's media query, and the Outlook-only one still in its conditional.
    expect(fragment).toContain('.mj-column-per-100')
    expect(fragment).toContain('.hide { display: none !important; }')
    expect(fragment).toMatch(/<!--\[if lte mso 11\]>\s*<style[\s\S]*?<\/style>\s*<!\[endif\]-->/)
    expect(fragment).toContain('Order the roast')
    // The body's content is there once, whole.
    const body = /<body[^>]*>([\s\S]*)<\/body>/.exec(html)![1].trim()
    expect(fragment.endsWith(body + '\n')).toBe(true)
  })

  it('keeps web fonts and leaves a fragment as it is', async () => {
    const html = (await compile('<mjml><mj-head><mj-font name="Lora" href="https://fonts.example/lora.css" /></mj-head><mj-body><mj-section><mj-column><mj-text font-family="Lora">Hi</mj-text></mj-column></mj-section></mj-body></mjml>')).html
    expect(htmlFragment(html)).toContain('https://fonts.example/lora.css')
    expect(htmlFragment('<div>Hi</div>')).toBe('<div>Hi</div>\n')
  })
})

describe('extractLinks and extractImages', () => {
  it('lists what a reader can click, with the text or the image they click on', async () => {
    expect(extractLinks(await compiled())).toEqual([
      { href: 'https://shop.example/roast', text: 'A bag of beans', image: true },
      { href: 'https://shop.example/grind?a=1&b=2', text: 'how we grind', image: false },
      { href: 'https://shop.example/roast', text: 'Order the roast', image: false },
      { href: 'mailto:hello@shop.example', text: 'hello@shop.example', image: false },
      { href: 'https://shop.example', text: 'https://shop.example/', image: false },
      { href: '{{unsubscribe}}', text: 'Unsubscribe', image: false },
      { href: null, text: 'nowhere', image: false },
    ])
  })

  it('lists images with their alt text', async () => {
    expect(extractImages(await compiled()).map((i) => [i.src, i.alt])).toEqual([
      ['https://img.example/hero.jpg', 'A bag of beans'],
      ['https://img.example/pixel.gif', ''], // MJML writes alt="" when the mj-image has none
    ])
  })

  it('skips what is hidden or only for Outlook', () => {
    const html = '<body><div style="display:none"><a href="a">x</a></div><!--[if mso]><a href="b">y</a><![endif]--><a href="c"><b>z</b> <img alt="q"></a></body>'
    expect(extractLinks(html)).toEqual([{ href: 'c', text: 'z q', image: true }])
  })
})

describe('htmlToText', () => {
  it('writes the email as plain text', async () => {
    expect(htmlToText(await compiled())).toBe(
      [
        'A bag of beans (https://shop.example/roast)',
        '',
        '** Winter roast',
        '------------------------------------------------------------',
        '',
        'Dark chocolate & orange peel.',
        'Roasted until 23 December.',
        '',
        '* Whole bean',
        '* Ground how we grind (https://shop.example/grind?a=1&b=2)',
        '',
        'Order the roast (https://shop.example/roast)',
        '',
        'Questions? hello@shop.example or https://shop.example/. Unsubscribe ({{unsubscribe}}) nowhere',
        '',
      ].join('\n'),
    )
  })

  it('leaves out the head, the preheader and scripts, and keeps ESP tags', () => {
    const html = '<html><head><title>T</title><style>p{}</style></head><body><div style="display:none;max-height:0">Preheader</div><p>Hi *|FNAME|*,</p><script>x()</script><p>{{#if vip}}VIP{{/if}}</p></body></html>'
    expect(htmlToText(html)).toBe('Hi *|FNAME|*,\n\n{{#if vip}}VIP{{/if}}\n')
  })

  it('numbers ordered lists, indents nested ones and keeps preformatted text', () => {
    const html = '<ol><li>One<ul><li>Inner</li></ul></li><li>Two</li></ol><pre>a\n  b</pre><hr><table><tr><td>Item</td><td>5 EUR</td></tr><tr><td>Total</td><td>5 EUR</td></tr></table>'
    expect(htmlToText(html)).toBe('1. One\n  * Inner\n2. Two\n\na\n  b\n\n' + '-'.repeat(60) + '\n\nItem 5 EUR\nTotal 5 EUR\n')
  })
})
