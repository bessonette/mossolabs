import { describe, expect, it } from 'vitest'
import { withDarkPreview, withImagesOff } from './files'
import { checkableUrls, copyFindings, GMAIL_CLIP_BYTES, isBroken, linkFlags, qaReport } from './qa'
import { checkSpelling, wordsToCheck } from './spelling'
import { applyPreviewData, detectTags } from '@/lib/mjml'

const page = (body: string) => `<html><head><title>T</title></head><body>${body}</body></html>`

describe('linkFlags', () => {
  it('flags what goes nowhere, and what is worth a second look', () => {
    expect(linkFlags(null)).toEqual(['missing'])
    expect(linkFlags(' # ')).toEqual(['missing'])
    expect(linkFlags('var(--cta-url)')).toEqual(['unresolved'])
    expect(linkFlags('shop.aurora.coffee/sale')).toEqual(['scheme'])
    expect(linkFlags('https://aurora.coffee/a b')).toEqual(['space'])
    expect(linkFlags('http://aurora.coffee')).toEqual(['insecure'])
    expect(linkFlags('https://example.com/x')).toEqual(['placeholder'])
    expect(linkFlags('https://shop.example/x')).toEqual(['placeholder'])
    expect(isBroken(['insecure', 'placeholder'])).toBe(false)
    expect(isBroken(['scheme'])).toBe(true)
  })

  it('passes real addresses and ESP tags', () => {
    for (const ok of ['https://aurora.coffee/?a=1&b=2', 'mailto:hi@aurora.coffee', 'tel:+4755555555', '#top', '{{ unsubscribe_url }}', '*|UNSUB|*', '[unsubscribe]', '%%view_online%%', 'https://aurora.coffee/?id={{ id }}', '{unsubscribe}']) {
      expect(linkFlags(ok), ok).toEqual([])
    }
  })
})

describe('qaReport', () => {
  const html = page(
    '<a href="https://aurora.coffee/roast"><img src="a.jpg" alt="Beans"></a><a href="https://aurora.coffee/roast">Order</a>' +
      '<a href="#">Later</a><a href="*|UNSUB|*">Unsubscribe</a><img src="b.jpg" alt="">',
  )

  it('groups links by address and names the variable an address comes from', () => {
    const { links, linkCount } = qaReport({ html, variables: [{ name: 'cta-url', value: 'https://aurora.coffee/roast' }] })
    expect(linkCount).toBe(4)
    expect(links).toEqual([
      { href: 'https://aurora.coffee/roast', uses: [{ text: 'Beans', image: true }, { text: 'Order', image: false }], flags: [], variable: 'cta-url' },
      { href: '#', uses: [{ text: 'Later', image: false }], flags: ['missing'], variable: undefined },
      { href: '*|UNSUB|*', uses: [{ text: 'Unsubscribe', image: false }], flags: [], variable: undefined },
    ])
  })

  it('checks the subject, preheader, size, links, alt text and the unsubscribe link', () => {
    const levels = (r: ReturnType<typeof qaReport>) => Object.fromEntries(r.checks.map((c) => [c.id, c.level]))
    expect(levels(qaReport({ html, issues: 2, banded: true }))).toEqual({
      issues: 'error', subject: 'warn', preheader: 'warn', size: 'ok', links: 'error', alt: 'warn', banded: 'warn', copy: 'ok',
    })
    const clean = page('<a href="https://aurora.coffee">Shop</a><a href="{{unsubscribe}}">Leave</a><img src="a.jpg" alt="Beans">')
    expect(levels(qaReport({ html: clean, subject: 'Back in stock', preheader: 'Until Christmas' }))).toEqual({
      issues: 'ok', subject: 'ok', preheader: 'ok', size: 'ok', links: 'ok', alt: 'ok', copy: 'ok',
    })
    const noUnsub = qaReport({ html: page('<a href="http://aurora.coffee">Shop</a>'), subject: 'x'.repeat(61) })
    expect(levels(noUnsub)).toMatchObject({ subject: 'warn', links: 'warn', unsubscribe: 'warn' })
    expect(levels(qaReport({ html: page('x'.repeat(GMAIL_CLIP_BYTES)) })).size).toBe('error')
  })

  it('carries the text version and the size in bytes', () => {
    const r = qaReport({ html: page('<p>Blåbær</p>') })
    expect(r.text).toBe('Blåbær\n')
    expect(r.bytes).toBe(page('<p>Blåbær</p>').length + 2)
  })
})

describe('copyFindings', () => {
  it('finds placeholder text and doubled words, not addresses or words said twice on purpose', () => {
    const text = 'Lorem ipsum dolor sit amet\nRoasted on on Monday. TODO: price\nSee [insert link] (https://todo.example/TODO)\nWe had had enough. Bye bye.\nThe theme is fine.'
    expect(copyFindings(text)).toEqual([
      { kind: 'placeholder', found: 'Lorem ipsum', line: 1 },
      { kind: 'placeholder', found: 'dolor sit amet', line: 1 },
      { kind: 'repeat', found: 'on on', line: 2 },
      { kind: 'placeholder', found: 'TODO', line: 2 },
      { kind: 'placeholder', found: '[insert link]', line: 3 },
    ])
    const report = qaReport({ html: page('<p>A headline</p><p>Hello hello there</p>') })
    expect(report.checks.find((c) => c.id === 'copy')).toMatchObject({ level: 'warn', title: '2 things to check in the copy' })
  })
})

describe('spelling', () => {
  it('picks the words worth checking', () => {
    const words = wordsToCheck("Hi {{ first_name }}, your *|ORDER|* is here: https://shop.example/recieve (mailto:hi@shop.example). It’s FREE until 23rd. Don't wait, don't.")
    expect([...words.keys()]).toEqual(['Hi', 'your', 'is', 'here', "It's", 'until', "Don't", 'wait', "don't"])
    expect(words.get("don't")).toBe(1)
  })

  it('finds misspellings with suggestions, by language, minus the ignored words', async () => {
    const text = 'We recieve the colour of Aurorabrew. We recieve it twice.'
    expect(await checkSpelling(text, 'en-GB')).toEqual([
      { word: 'recieve', count: 2, suggestions: expect.arrayContaining(['receive']) },
      { word: 'Aurorabrew', count: 1, suggestions: expect.any(Array) },
    ])
    expect((await checkSpelling(text, 'en-US', ['aurorabrew'])).map((m) => m.word)).toEqual(['recieve', 'colour'])
  })
})

describe('preview transforms', () => {
  it('shows sample values for ESP tags, however they are spaced, escaped', () => {
    const html = '<p>Hi {{first_name}} and {{ first_name }}, *|FNAME|* <a href="{{ url }}">go</a> {{ first_name_2 }}</p>'
    expect(applyPreviewData(html, [{ tag: '{{ first_name }}', value: 'Ada & <Co>' }, { tag: '*|FNAME|*', value: 'Ada' }, { tag: '{{url}}', value: 'https://a.example/?a=1&b=2' }])).toBe(
      '<p>Hi Ada &amp; &lt;Co&gt; and Ada &amp; &lt;Co&gt;, Ada <a href="https://a.example/?a=1&amp;b=2">go</a> {{ first_name_2 }}</p>',
    )
    expect(applyPreviewData(html, [{ tag: '  ', value: 'x' }])).toBe(html)
  })

  it('finds the tags an email uses, to offer them', () => {
    expect(detectTags('Hi {{ first_name }} {{first_name}} *|FNAME|* %%city%% {{#if vip}}x{{else}}y{{/if}} {{> partial}}')).toEqual(['{{ first_name }}', '{{first_name}}', '*|FNAME|*', '%%city%%'])
  })

  it('asks a server only about whole web addresses', () => {
    const { links } = qaReport({ html: page('<a href="https://a.example/x">a</a><a href="http://b.example">b</a><a href="mailto:x@a.example">m</a><a href="{{ url }}">t</a><a href="https://a.example/?id={{ id }}">q</a><a href="#">h</a><a href="a.example">n</a>') })
    expect(checkableUrls(links)).toEqual(['https://a.example/x', 'http://b.example'])
  })

  it('marks where the refused images were (the refusal is previewDocument’s policy)', () => {
    expect(withImagesOff('<html><head><title>T</title></head><body><img src="a.png" alt="A"></body></html>')).toMatch(
      /^<html><head><style>[^<]+<\/style><title>T/,
    )
  })

  it('applies the email\'s own dark styles, or inverts when it has none', () => {
    const own = withDarkPreview('<head><style>@media (prefers-color-scheme: dark) { .a { color: #fff } } @media (prefers-color-scheme:light){.b{}}</style></head>')
    expect(own.mode).toBe('own')
    expect(own.html).toContain('@media (min-width: 0) { .a { color: #fff } } @media (max-width: 0){.b{}}')
    const inverted = withDarkPreview('<html><head></head><body></body></html>')
    expect(inverted.mode).toBe('inverted')
    expect(inverted.html).toContain('filter: invert(1) hue-rotate(180deg)')
  })
})
