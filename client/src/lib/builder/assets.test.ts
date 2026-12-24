import { describe, expect, it } from 'vitest'
import { fmtBytes } from '@/lib/format'
import { assembleForExport, countdownTag, emailCountdowns, exportAssetUrls, goalTag, hostedImageUrl, imageTag, keepFreshUrls, previewAssetUrls, previewCountdownUrls, previewGoalUrls } from '.'
import { assemble, referencedGoals } from '@/lib/mjml'

const hero = {
  id: 1,
  name: 'hero.jpg',
  url: 'https://api.example/api/assets/1/clean?expires=1&signature=x',
  url_expires_at: '2026-12-02T13:00:00.000Z',
  public_url: 'https://api.example/api/i/abc/hero.jpg',
}
const logo = { ...hero, id: 2, name: 'logo.png', url: 'https://api.example/api/assets/2/clean?s=y', public_url: 'https://api.example/api/i/def/logo.png' }

const doc = (body: string) => `<mjml><mj-body><mj-section><mj-column>${body}</mj-column></mj-section></mj-body></mjml>`

describe('hostedImageUrl', () => {
  it.each([
    ['https://cdn.client.com/email', 'https://cdn.client.com/email/hero.jpg'],
    ['https://cdn.client.com/email/', 'https://cdn.client.com/email/hero.jpg'],
    ['https://cdn.client.com/email//', 'https://cdn.client.com/email/hero.jpg'],
    [' https://cdn.client.com ', 'https://cdn.client.com/hero.jpg'],
  ])('%s → %s', (base, url) => expect(hostedImageUrl(base, 'hero.jpg')).toBe(url))
})

describe('previewAssetUrls', () => {
  it('uses the clean signed links', () => {
    expect(previewAssetUrls([hero])).toEqual([{ name: 'hero.jpg', url: hero.url }])
  })
})

describe('exportAssetUrls', () => {
  it('points at the image host when one is set', () => {
    expect(exportAssetUrls([hero, logo], 'https://cdn.client.com/email/')).toEqual({
      assets: [
        { name: 'hero.jpg', url: 'https://cdn.client.com/email/hero.jpg' },
        { name: 'logo.png', url: 'https://cdn.client.com/email/logo.png' },
      ],
      banded: false,
    })
  })
  it.each([null, undefined, '', '  '])('falls back to the public banded copies when the host is %j', (base) => {
    expect(exportAssetUrls([hero], base)).toEqual({ assets: [{ name: 'hero.jpg', url: hero.public_url }], banded: true })
  })
})

describe('assembleForExport', () => {
  it('never exports a signed clean link', () => {
    for (const base of [null, 'https://cdn.client.com/email']) {
      const { mjml } = assembleForExport({ mjml: doc(imageTag('hero.jpg')) }, [hero], base)
      expect(mjml).not.toContain('/clean')
    }
  })
  it('resolves to the host, and says nothing about a band', () => {
    const out = assembleForExport({ mjml: doc(imageTag('hero.jpg')) }, [hero], 'https://cdn.client.com/email')
    expect(out.mjml).toContain('src="https://cdn.client.com/email/hero.jpg"')
    expect(out).toMatchObject({ images: ['hero.jpg'], banded: false, warnings: [] })
  })
  it('resolves to the banded public URL without a host, and says so', () => {
    const out = assembleForExport({ mjml: doc(imageTag('hero.jpg')) }, [hero], null)
    expect(out.mjml).toContain(`src="${hero.public_url}"`)
    expect(out).toMatchObject({ images: ['hero.jpg'], banded: true })
  })
  it('counts images that come from blocks and styles', () => {
    const out = assembleForExport(
      {
        mjml: doc('<mj-include path="b" />'),
        blocks: [{ slug: 'b', mjml: '<mj-image src="asset:logo.png" />' }],
        brand: { settings: {}, css: '.x { background: url(asset:hero.jpg); }' },
      },
      [hero, logo],
      null,
    )
    expect(out.images.sort()).toEqual(['hero.jpg', 'logo.png'])
    expect(out.banded).toBe(true)
    expect(out.mjml).toContain(`url(${hero.public_url})`)
  })
  it('is not banded when the email shows no images', () => {
    expect(assembleForExport({ mjml: doc('<mj-text>Hi</mj-text>') }, [hero], null)).toMatchObject({ images: [], banded: false })
  })
  it('ignores an unknown name (left as is, with a warning)', () => {
    const out = assembleForExport({ mjml: doc(imageTag('nope.jpg')) }, [hero], null)
    expect(out).toMatchObject({ images: [], banded: false })
    expect(out.mjml).toContain('asset:nope.jpg')
    expect(out.warnings[0].message).toContain('"nope.jpg" is not among this client')
  })
})

describe('countdowns', () => {
  const sale = { slug: 'sale', name: 'Sale "ends"', gif: { width: 320 }, gif_url: 'https://api.example/c/abc.gif', preview_gif_url: 'https://api.example/c/abc.gif?preview=1' }

  it('writes the tag at the width the image is drawn for, its name as the alt text', () => {
    expect(countdownTag(sale as never)).toBe('<mj-image src="countdown:sale" width="320px" alt="Sale &quot;ends&quot;" />')
  })
  it('offers only countdowns to a deadline for emails', () => {
    expect(emailCountdowns([{ mode: 'deadline', id: 1 }, { mode: 'evergreen', id: 2 }] as const).map((c) => c.id)).toEqual([1])
  })
  it('previews the banded image and exports the live one', () => {
    expect(previewCountdownUrls([sale])).toEqual([{ slug: 'sale', url: sale.preview_gif_url }])
    const source = { mjml: doc('<mj-image src="countdown:sale" />'), countdowns: previewCountdownUrls([sale]) }
    const out = assembleForExport(source, [], null, [sale])
    expect(out.mjml).toContain('src="https://api.example/c/abc.gif"')
    expect(out.warnings).toEqual([])
  })
})

describe('goals', () => {
  const bank = { slug: 'food-bank', name: 'Food <bank>', image: { width: 400 }, image_url: 'https://api.example/g/xyz.png', preview_image_url: 'https://api.example/g/xyz.png?preview=1' }

  it('writes the tag at the width the image is drawn for, its name as the alt text', () => {
    expect(goalTag(bank as never)).toBe('<mj-image src="goal:food-bank" width="400px" alt="Food &lt;bank>" />')
  })
  it('previews the banded image and exports the live one', () => {
    expect(previewGoalUrls([bank])).toEqual([{ slug: 'food-bank', url: bank.preview_image_url }])
    const source = { mjml: doc('<mj-image src="goal:food-bank" />'), goals: previewGoalUrls([bank]) }
    expect(assemble(source).mjml).toContain('src="https://api.example/g/xyz.png?preview=1"')
    const out = assembleForExport(source, [], null, [], [bank])
    expect(out.mjml).toContain('src="https://api.example/g/xyz.png"')
    expect(out.warnings).toEqual([])
  })
  it('warns about a goal the client does not have, and leaves it as written', () => {
    const out = assemble({ mjml: doc('<mj-image src="goal:nope" />'), goals: [] })
    expect(out.mjml).toContain('goal:nope')
    expect(out.warnings[0].message).toBe('Goal "nope" is not among this client\'s goals.')
    expect(referencedGoals(out.mjml)).toEqual(['nope'])
  })
})

describe('keepFreshUrls', () => {
  const now = new Date('2026-12-02T12:00:00.000Z').getTime()
  const signed = (url: string, expires: string) => ({ ...hero, url, url_expires_at: expires })

  it('keeps a link with 30 minutes or more left', () => {
    const prev = [signed('old', '2026-12-02T12:30:00.000Z')]
    expect(keepFreshUrls(prev, [signed('new', '2026-12-02T13:00:00.000Z')], now)[0].url).toBe('old')
  })
  it('takes the new link when the old one is close to expiring', () => {
    const prev = [signed('old', '2026-12-02T12:29:59.000Z')]
    expect(keepFreshUrls(prev, [signed('new', '2026-12-02T13:00:00.000Z')], now)[0]).toMatchObject({
      url: 'new',
      url_expires_at: '2026-12-02T13:00:00.000Z',
    })
  })
  it('takes the new link when the image was replaced (new public URL)', () => {
    const prev = [signed('old', '2026-12-02T12:59:00.000Z')]
    const next = [{ ...signed('new', '2026-12-02T13:00:00.000Z'), public_url: 'https://api.example/api/i/zzz/hero.jpg' }]
    expect(keepFreshUrls(prev, next, now)[0].url).toBe('new')
  })
  it('passes new images and a first fetch through', () => {
    const next = [signed('new', '2026-12-02T13:00:00.000Z')]
    expect(keepFreshUrls(undefined, next, now)).toBe(next)
    expect(keepFreshUrls([], next, now)[0].url).toBe('new')
  })
})

describe('fmtBytes', () => {
  it.each([
    [0, '0 bytes'],
    [1, '1 byte'],
    [512, '512 bytes'],
    [22_630, '22 KB'],
    [2 * 1024 * 1024, '2 MB'],
    [2.4 * 1024 * 1024, '2.4 MB'],
    [13_002_342, '12.4 MB'],
    [50 * 1024 * 1024, '50 MB'],
  ])('%d → %s', (n, s) => expect(fmtBytes(n)).toBe(s))
  it('is an em dash for nothing', () => expect(fmtBytes(null)).toBe('—'))
})
