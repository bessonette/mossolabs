import { describe, expect, it } from 'vitest'
import { CD_PRESETS, COUNTDOWN_STYLE_DEFAULTS, countdownPreset, countdownStyle, shade } from './countdown'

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
})
