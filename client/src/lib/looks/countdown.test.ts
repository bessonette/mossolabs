import { describe, expect, it } from 'vitest'
import { gifLookFixture } from '@/lib/fixtures'
import {
  CD_PRESETS,
  COUNTDOWN_STYLE_DEFAULTS,
  countdownPreset,
  countdownStyle,
  GIF_FONT_INFO,
  GIF_FONTS,
  gifFont,
  gifFromStyle,
  lookSummary,
  shade,
  styleFromGif,
  tileOn,
} from './countdown'

describe('countdown looks', () => {
  it('give missing or bad values their defaults: the original boxes', () => {
    expect(countdownStyle({})).toEqual(COUNTDOWN_STYLE_DEFAULTS)
    expect(countdownStyle({ layout: 'x', size: 'big', color: 'red', font: 'a;b', split: 'true', weight: 640, radius: 99 })).toEqual({
      ...COUNTDOWN_STYLE_DEFAULTS,
      weight: 600,
      radius: 24,
    })
  })

  it('darken a tile for its lower half', () => {
    expect(shade('#ffffff')).toBe('#ebebeb')
    expect(shade('#fff', 0.5)).toBe('#808080')
    expect(shade('#B72F3A', 0)).toBe('#b72f3a')
    expect(shade('nonsense')).toBe('nonsense')
  })

  it('make presets in the brand’s colours, each a whole valid look', () => {
    const brand = { accent: '#b72f3a', text: '#16171a' }
    for (const p of CD_PRESETS) expect(countdownStyle({ ...countdownPreset(p, brand) })).toEqual(countdownPreset(p, brand))
    expect(countdownPreset('flip', brand)).toMatchObject({ layout: 'digits', split: true, color: '#b72f3a', animate: 'flip' })
  })

  it('pick a tile colour that shows on what the countdown sits on', () => {
    expect(tileOn('#ffffff')).toBe('#f1f1ee')
    expect(tileOn('#fff')).toBe('#f1f1ee')
    expect(tileOn('#c8102e')).toBe('#ffffff')
    expect(tileOn('')).toBe('#ffffff')
    expect(countdownPreset('tiles', { accent: '#c8102e', text: '#16171a', surface: '#ffffff' }).background).toBe('#f1f1ee')
    expect(countdownPreset('flip', { accent: '#c8102e', text: '#16171a', surface: '#16171a' }).background).toBe('#ffffff')
  })

  it('find the bundled email font for a site’s font stack', () => {
    expect(gifFont("'Bebas Neue', sans-serif", 400)).toBe('bebas-neue')
    expect(gifFont('Lato, sans-serif', 700)).toBe('lato')
    expect(gifFont('Lato', 900)).toBe('lato-black')
    expect(gifFont('Georgia, serif', 700)).toBe('serif')
    expect(gifFont('monospace', 700)).toBe('mono')
    expect(gifFont("'Brandon Grotesque', sans-serif", 700)).toBe('sans')
    expect(gifFont('', 700)).toBe('sans')
    // Every bundled font comes back as itself.
    for (const f of GIF_FONTS) expect(gifFont(GIF_FONT_INFO[f].stack, GIF_FONT_INFO[f].weight)).toBe(f)
  })

  it('put a look on an email image, keeping what only the image has', () => {
    const flip = countdownPreset('flip', { accent: '#c8102e', text: '#16171a', surface: '#c8102e' })
    const gif = gifFromStyle({ ...flip, labelColor: '#fff', gap: 40, digitGap: 16, font: "'Bebas Neue', sans-serif" }, { ...gifLookFixture, width: 600, units: 'hms', background: '#C8102E' })
    expect(gif).toMatchObject({
      width: 600, units: 'hms', background: '#C8102E', labels: gifLookFixture.labels,
      layout: 'digits', tile: '#FFFFFF', color: '#C8102E', label_color: '#FFFFFF', split: true, radius: 4, shadow: true,
      border: null, separator: 'none', font: 'bebas-neue',
      // Within the image's own limits.
      gap: 32, digit_gap: 12,
    })
    // No tiles: the image's original numbers and colons, its own colours where the look has none.
    expect(gifFromStyle(COUNTDOWN_STYLE_DEFAULTS, gifLookFixture)).toEqual(gifLookFixture)
    expect(gifFromStyle(countdownPreset('inline', { accent: '#c8102e', text: '#16171a' }), gifLookFixture)).toMatchObject({ layout: 'plain', separator: 'colon', gap: null })
  })

  it('take an email image’s look back as one a pop-up can wear', () => {
    const gif = { ...gifLookFixture, layout: 'units' as const, tile: '#16171A', color: '#FFFFFF', radius: 8, border: '#C8102E', font: 'anton' as const, gap: 12 }
    const style = styleFromGif(gif)
    expect(style).toMatchObject({ layout: 'units', background: '#16171a', color: '#ffffff', radius: 8, border: '#c8102e', font: "'Mosso Anton', Anton, sans-serif", weight: 400, gap: 12 })
    expect(countdownStyle({ ...style })).toEqual(style)
    // And back again, unchanged.
    expect(gifFromStyle(style, gifLookFixture)).toEqual(gif)
    expect(styleFromGif(gifLookFixture)).toMatchObject({ layout: 'units', background: '', separator: 'colon' })
  })

  it('sum a look up in a line', () => {
    expect(lookSummary(countdownPreset('flip', { accent: '#c8102e', text: '#16171a' }))).toBe('A tile per digit, split, rounded, shadow, flip on the site')
    expect(lookSummary(COUNTDOWN_STYLE_DEFAULTS)).toBe('A box per unit')
  })
})
