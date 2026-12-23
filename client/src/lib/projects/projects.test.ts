import { describe, expect, it } from 'vitest'
import { addDays, fmtDay, isPast, parseDay } from './dates'
import { flagCounts, percent, progressParts } from './progress'

describe('calendar days', () => {
  it('reads and formats a day without moving it across time zones', () => {
    expect(parseDay('2026-12-10')?.getDate()).toBe(10)
    expect(fmtDay('2026-12-10')).toBe('Dec 10, 2026')
    expect(fmtDay(null)).toBe('—')
    expect(parseDay('not a day')).toBeNull()
  })
  it('moves a day, across months and back', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays(null, 7)).toBeNull()
  })
  it('knows when a day has passed', () => {
    const today = new Date(2026, 11, 3, 15)
    expect(isPast('2026-12-02', today)).toBe(true)
    expect(isPast('2026-12-03', today)).toBe(false)
    expect(isPast(null, today)).toBe(false)
  })
})

describe('progress', () => {
  it('keeps deliverables and tasks apart', () => {
    expect(progressParts({ deliverables: 4, deliverables_done: 1, tasks: 12, tasks_done: 12 })).toEqual({
      deliverables: { done: 1, total: 4, percent: 25 },
      tasks: { done: 12, total: 12, percent: 100 },
    })
  })
  it('rounds down and is 0 with nothing to count', () => {
    expect(percent(2, 3)).toBe(66)
    expect(percent(0, 0)).toBe(0)
  })
})

describe('flagCounts', () => {
  it('counts deliverables per flag, in the flags\' order', () => {
    const d = (flags: ('ready_for_review' | 'overdue' | 'no_tasks' | 'open_tasks')[]) => ({ id: 1, name: 'x', kind: 'email' as const, status: 'planned' as const, due_on: null, flags })
    expect(flagCounts({ deliverables: [d(['overdue']), d(['ready_for_review', 'overdue']), d([])] })).toEqual([
      ['ready_for_review', 1],
      ['overdue', 2],
    ])
  })
})
