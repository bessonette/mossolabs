import { describe, expect, it } from 'vitest'
import { restoreText, type GoalChange } from './goal-changes'

const change = (c: Partial<GoalChange>): GoalChange => ({
  by: 'Food bank office', current_before: 3120, current_after: 3400, supporters_before: 40, supporters_after: 40, created_at: '2026-12-24T15:10:00Z', ...c,
})
const amount = (n: number) => `$${n}`

describe('goal changes', () => {
  it('say a restore puts back only what the change changed', () => {
    expect(restoreText(change({}), amount)).toBe('Put back $3120')
    expect(restoreText(change({ current_after: 3120, supporters_after: 41 }), amount)).toBe('Put back 40 supporters')
    expect(restoreText(change({ supporters_after: 41 }), amount)).toBe('Put back $3120 and 40 supporters')
    expect(restoreText(change({ current_after: 3120, supporters_before: null, supporters_after: 12 }), amount)).toBe('Put back no supporter count')
  })
})
