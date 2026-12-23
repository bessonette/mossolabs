import { EMPTY, fmtDate } from '@/lib/format'

// The API sends calendar days (`due_on`, `stage_dates`) as "YYYY-MM-DD", with no time and no zone.
// `new Date("2026-12-10")` would read that as UTC midnight and show the day before west of UTC, so
// these helpers read and move them as local days.

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/

/** "2026-12-10" → a local Date at midnight, or null. */
export function parseDay(day: string | null | undefined): Date | null {
  const m = day ? DAY.exec(day) : null
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

/** A local Date → "2026-12-10". */
export function toDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** "Dec 10, 2026" for a calendar day; an em dash for none. */
export function fmtDay(day: string | null | undefined): string {
  const d = parseDay(day)
  return d ? fmtDate(d) : EMPTY
}

/** The day `days` later (earlier when negative); null stays null. */
export function addDays(day: string | null | undefined, days: number): string | null {
  const d = parseDay(day)
  if (!d) return null
  d.setDate(d.getDate() + days)
  return toDay(d)
}

/** Has the day passed (before today)? */
export function isPast(day: string | null | undefined, today: Date = new Date()): boolean {
  const d = parseDay(day)
  if (!d) return false
  return toDay(d) < toDay(today)
}
