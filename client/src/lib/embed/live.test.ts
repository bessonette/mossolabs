import { describe, expect, it } from 'vitest'
import { countdownEnd, countdownParts, goalAmount, goalFillCss, goalMarks, goalMarksCss, goalPercent, goalShare, goalTarget, goalText, pad } from './live'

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

  it('start the bar part way, and run on to stretch targets once the first is passed', () => {
    const appeal = { ...goal, current: 45_000, target: 50_000, start: 40_000, stretch: [75_000, 60_000] }
    expect(goalShare(appeal)).toBeCloseTo(0.5)
    expect(goalShare({ ...appeal, current: 30_000 })).toBe(0)
    expect(goalTarget(appeal)).toBe(50_000)
    // Past the target: the next stretch target, then the last once all are passed.
    expect(goalTarget({ ...appeal, current: 52_000 })).toBe(60_000)
    expect(goalShare({ ...appeal, current: 50_000 })).toBeCloseTo(0.5)
    expect(goalTarget({ ...appeal, current: 90_000 })).toBe(75_000)
    expect(goalShare({ ...appeal, current: 90_000 })).toBe(1)
    expect(goalText('{current} of {target}, {left} to go ({percent})', { ...appeal, current: 52_000 }, 'en-US')).toBe('$52,000 of $60,000, $8,000 to go (86%)')
    // {percent} is the share of the target raised, whatever the start, so it agrees with the amounts.
    expect(goalPercent(appeal)).toBeCloseTo(0.9)
    expect(goalText('{percent}', appeal, 'en-US')).toBe('90%')
    // A start at or above the target is kept below it.
    expect(goalShare({ current: 10, target: 10, start: 50 })).toBe(1)
  })

  it('place the milestones between where the bar starts and the target it runs to', () => {
    const appeal = { current: 45_000, target: 50_000, start: 40_000, milestones: [{ amount: 42_500, label: 'Match' }, { amount: 47_500, label: '' }, { amount: 55_000, label: 'Later' }, { amount: 30_000, label: 'Before' }] }
    expect(goalMarks(appeal)).toEqual([
      { at: 0.25, label: 'Match', reached: true },
      { at: 0.75, label: '', reached: false },
    ])
    expect(goalMarksCss('mp-n-Goal-1', goalMarks(appeal), false)).toEqual(['.mp-n-Goal-1 .mp-goal-mark-0{left:25%}', '.mp-n-Goal-1 .mp-goal-mark-1{left:75%}'])
    expect(goalMarksCss('mp-n-G"}x', goalMarks(appeal), true)[0]).toBe('.mp-n-Gx .mp-goal-mark-0{bottom:25%}')
    expect(goalMarks({ current: 1, target: 5 })).toEqual([])
  })

  it('count supporters, and leave a line about them empty when the goal does not count them', () => {
    expect(goalText('{supporters} donors', { ...goal, supporters: 1312 }, 'en-US')).toBe('1,312 donors')
    expect(goalText('{supporters} donors', { ...goal, supporters: null }, 'en-US')).toBe('')
    expect(goalText('{supporters} donors', goal, 'en-US')).toBe('')
    expect(goalText('{percent}', goal, 'en-US')).toBe('24%')
  })

  it('fill as rules: the width for bars published before shapes, a share for the rest', () => {
    expect(goalFillCss('mp-n-Goal-1', { current: 3117, target: 5000 })).toEqual(['.mp-n-Goal-1 .mp-goal-fill{width:62.3%}', '.mp-n-Goal-1{--mp-p:62.3;--mp-t:62.3}'])
    expect(goalFillCss('x;}y', { current: 9, target: 5 })).toEqual(['.xy .mp-goal-fill{width:100%}', '.xy{--mp-p:100;--mp-t:100}'])
    // From a start, the bar runs from it; the ring (and {percent}) count from zero.
    expect(goalFillCss('g', { current: 45_000, target: 50_000, start: 40_000 })).toEqual(['.g .mp-goal-fill{width:50%}', '.g{--mp-p:50;--mp-t:90}'])
  })
})
