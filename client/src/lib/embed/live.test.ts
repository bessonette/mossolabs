import { describe, expect, it } from 'vitest'
import { countdownEnd, countdownParts, goalAmount, goalShare, goalText, pad } from './live'

describe('countdowns', () => {
  const at = (d: number, h: number, m: number, s: number) => ((d * 24 + h) * 60 + m) * 60_000 + s * 1000

  it('splits what is left into the units shown, the largest taking the rest', () => {
    expect(countdownParts(at(2, 3, 4, 5), 'dhms')).toEqual({ d: 2, h: 3, m: 4, s: 5 })
    expect(countdownParts(at(2, 3, 4, 5), 'hms')).toEqual({ h: 51, m: 4, s: 5 })
    expect(countdownParts(at(0, 1, 4, 5), 'ms')).toEqual({ m: 64, s: 5 })
  })

  it('reaches zero at the end, not a second early, and never goes below it', () => {
    expect(countdownParts(400, 'ms')).toEqual({ m: 0, s: 1 })
    expect(countdownParts(0, 'ms')).toEqual({ m: 0, s: 0 })
    expect(countdownParts(-5000, 'dhms')).toEqual({ d: 0, h: 0, m: 0, s: 0 })
  })

  it('counts a started minute when seconds are not shown', () => {
    expect(countdownParts(at(0, 0, 4, 5), 'dhm')).toEqual({ d: 0, h: 0, m: 5 })
    expect(countdownParts(at(0, 0, 4, 0), 'dhm')).toEqual({ d: 0, h: 0, m: 4 })
  })

  it('pads to two digits', () => {
    expect([pad(0), pad(7), pad(42), pad(120)]).toEqual(['00', '07', '42', '120'])
  })

  it('ends at the deadline, or a duration after this visitor first saw it', () => {
    expect(countdownEnd({ mode: 'deadline', ends_at: '2027-01-31T23:59:00.000000Z', duration: null }, null)).toBe(Date.UTC(2027, 0, 31, 23, 59))
    expect(countdownEnd({ mode: 'deadline', ends_at: 'soon', duration: null }, null)).toBeNull()
    expect(countdownEnd({ mode: 'evergreen', ends_at: null, duration: 900 }, null)).toBeNull()
    expect(countdownEnd({ mode: 'evergreen', ends_at: null, duration: 900 }, 1_000)).toBe(901_000)
  })
})

describe('goals', () => {
  const goal = { id: 1, current: 1240, target: 5000, format: 'currency' as const, currency: 'USD' }

  it('fills from 0 to 1, full at or past the target', () => {
    expect(goalShare(goal)).toBeCloseTo(0.248)
    expect(goalShare({ current: 6000, target: 5000 })).toBe(1)
    expect(goalShare({ current: 5, target: 0 })).toBe(0)
  })

  it('writes amounts as numbers or money, whole units', () => {
    expect(goalAmount(1240, goal, 'en-US')).toBe('$1,240')
    expect(goalAmount(1240, { format: 'number', currency: null }, 'en-US')).toBe('1,240')
    expect(goalAmount(1240, { format: 'currency', currency: 'NOPE' }, 'en-US')).toBe('1,240')
  })

  it('fills the tokens of the text and leaves the rest as written', () => {
    expect(goalText('{current} raised of {target} ({percent}), {left} to go', goal, 'en-US')).toBe('$1,240 raised of $5,000 (24%), $3,760 to go')
    expect(goalText('{nope} <b>{percent}</b>', { ...goal, current: 9000 }, 'en-US')).toBe('{nope} <b>100%</b>')
  })
})
