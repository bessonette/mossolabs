import { fmtNum } from '@/lib/format'

/** One change to a goal's numbers, as the agency's list (GoalUpdate) and the client's page (PublicGoal) both have it. */
export interface GoalChange {
  id?: number
  by: string | null
  current_before: number
  current_after: number
  supporters_before: number | null
  supporters_after: number | null
  created_at: string
}

/** A supporter count as a change shows it: "none" when there is no count. */
export const changeCount = (n: number | null) => (n === null ? 'none' : fmtNum(n))

/** What restoring a change puts back: only what it changed. */
export function restoreText(c: GoalChange, amount: (n: number) => string): string {
  const parts = [
    ...(c.current_before !== c.current_after ? [amount(c.current_before)] : []),
    ...(c.supporters_before !== c.supporters_after ? [c.supporters_before === null ? 'no supporter count' : `${changeCount(c.supporters_before)} supporters`] : []),
  ]
  return `Put back ${parts.join(' and ')}`
}
