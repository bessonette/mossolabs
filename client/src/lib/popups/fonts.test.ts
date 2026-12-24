import { describe, expect, it } from 'vitest'
import type { PopupDocument } from './document'
import { clientFontStack, fontsUsed, fontUrl, ourFamily, siteFonts, WEB_FONTS, webFontStack } from './fonts'
import { gifFont } from '../looks/countdown'

const anton = WEB_FONTS.find((f) => f.key === 'anton')!
const upload = { id: 12, name: 'Aurora Display', weight: 700, family: 'Mosso F12', url: 'https://api.example/f/abc.ttf' }

describe('pop-up fonts', () => {
  it('tell our families from a site’s own', () => {
    expect(ourFamily(webFontStack(anton))).toBe('Mosso Anton')
    expect(ourFamily(clientFontStack(upload))).toBe('Mosso F12')
    expect(ourFamily('Anton, sans-serif')).toBeNull()
    expect(ourFamily("'Mosso Anton;}', serif")).toBeNull()
    expect(ourFamily('')).toBeNull()
    expect(ourFamily(4)).toBeNull()
  })

  it('list every font of ours a document uses, once', () => {
    const doc = {
      root: { props: { font: webFontStack(anton), headingFont: clientFontStack(upload) } },
      content: [
        { type: 'Countdown', props: { id: 'c1', font: webFontStack(anton) } },
        { type: 'Columns', props: { id: 'k', left: [{ type: 'Countdown', props: { id: 'c2', font: "'Mosso Space Mono', monospace" } }], right: [] } },
        { type: 'Countdown', props: { id: 'c3', font: 'Georgia, serif' } },
      ],
    } as unknown as PopupDocument
    expect(fontsUsed(doc).sort()).toEqual(['Mosso Anton', 'Mosso F12', 'Mosso Space Mono'])
  })

  it('find the files for those families', () => {
    expect(siteFonts(['Mosso Anton', 'Mosso F12', 'Mosso F99'], 'https://api.example', [upload])).toEqual([
      { family: 'Mosso Anton', url: 'https://api.example/f/b/anton.woff2', weight: 400 },
      { family: 'Mosso F12', url: upload.url, weight: 700 },
    ])
  })

  it('take only plain http(s) font addresses', () => {
    expect(fontUrl('https://api.example/f/b/anton.woff2')).toBe('https://api.example/f/b/anton.woff2')
    expect(fontUrl('javascript:alert(1)')).toBeNull()
    expect(fontUrl('https://x.example/a.ttf) , url(https://evil')).toBeNull()
    expect(fontUrl(null)).toBeNull()
  })

  it('map our families to the email image’s fonts', () => {
    expect(gifFont(clientFontStack(upload), 700)).toBe('u:12')
    expect(gifFont(webFontStack(anton), 400)).toBe('anton')
  })
})
