import type { EmbedCountdown, EmbedGoal } from './contract'

/**
 * What a countdown and a goal show at a given moment: pure functions, shared by the embed script
 * (on clients' sites) and the pop-up editor's canvas, so the two agree to the second. Every
 * string here is text (set with textContent or as a React child), never markup.
 */

/** Which units a countdown shows; the largest one takes what is above it (`hms` at two days is 48 hours). */
export const COUNTDOWN_UNITS = ['dhms', 'dhm', 'hms', 'ms'] as const
export type CountdownUnits = (typeof COUNTDOWN_UNITS)[number]
export type CountdownUnit = 'd' | 'h' | 'm' | 's'

const SECONDS: Record<CountdownUnit, number> = { d: 86_400, h: 3600, m: 60, s: 1 }

/** The units in `units`, largest first. */
export const unitsOf = (units: CountdownUnits): CountdownUnit[] => [...units] as CountdownUnit[]

/**
 * Whole units left. Seconds round up, so the display reaches zero at the deadline, not a
 * second before it.
 */
export function countdownParts(msLeft: number, units: CountdownUnits): Partial<Record<CountdownUnit, number>> {
  let left = Math.max(0, Math.ceil(msLeft / 1000))
  const list = unitsOf(units)
  // Below the smallest unit shown (no seconds): count a started minute as a whole one.
  const smallest = SECONDS[list[list.length - 1]]
  if (smallest > 1) left = Math.ceil(left / smallest) * smallest
  const parts: Partial<Record<CountdownUnit, number>> = {}
  for (const unit of list) {
    parts[unit] = Math.floor(left / SECONDS[unit])
    left -= parts[unit]! * SECONDS[unit]
  }
  return parts
}

/** Two digits at least: 07, 42, 120. */
export const pad = (n: number): string => String(n).padStart(2, '0')

/**
 * When the countdown ends for this visitor (ms since the epoch): a deadline's moment, or an
 * evergreen one's duration from when they first saw it. Null: an evergreen one not yet seen
 * (it starts on the first view), or a countdown with nothing to count to.
 */
export function countdownEnd(c: Pick<EmbedCountdown, 'mode' | 'ends_at' | 'duration'>, firstSeen: number | null): number | null {
  if (c.mode === 'deadline') {
    const t = c.ends_at ? Date.parse(c.ends_at) : NaN
    return Number.isFinite(t) ? t : null
  }
  if (firstSeen === null || !c.duration || c.duration <= 0) return null
  return firstSeen + c.duration * 1000
}

/** How far the goal is, 0 to 1 (full at or past the target). */
export const goalShare = (g: Pick<EmbedGoal, 'current' | 'target'>): number => (g.target > 0 ? Math.min(1, Math.max(0, g.current / g.target)) : 0)

/** A goal's number as text: 1,240 or $1,240 (whole units, in the visitor's language). */
export function goalAmount(n: number, g: Pick<EmbedGoal, 'format' | 'currency'>, locale?: string): string {
  try {
    if (g.format === 'currency' && g.currency) {
      return new Intl.NumberFormat(locale, { style: 'currency', currency: g.currency, maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(n)
    }
  } catch {
    // an unknown currency code: plain number
  }
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(n)
}

/** The tokens a Goal element's text may use. */
export const GOAL_TOKENS = ['{current}', '{target}', '{percent}', '{left}'] as const

/**
 * A Goal element's text with its tokens filled: `{current}`, `{target}`, `{percent}` (62%) and
 * `{left}` (what is still to go, never below zero). Anything else is left as written.
 */
export function goalText(template: string, g: EmbedGoal, locale?: string): string {
  const values: Record<string, string> = {
    '{current}': goalAmount(g.current, g, locale),
    '{target}': goalAmount(g.target, g, locale),
    '{percent}': `${Math.floor(goalShare(g) * 100)}%`,
    '{left}': goalAmount(Math.max(0, g.target - g.current), g, locale),
  }
  return template.replace(/\{(?:current|target|percent|left)\}/g, (t) => values[t])
}

/**
 * A goal's bar at `share` (0 to 1), for the element with class `cls` (its `mp-n-…`): the
 * editor's canvas and the embed script add it to the stylesheet (never a `style` attribute).
 */
export const goalFillCss = (cls: string, share: number): string =>
  `.${cls.replace(/[^A-Za-z0-9_-]/g, '')} .mp-goal-fill{width:${Math.round(Math.min(1, Math.max(0, share)) * 1000) / 10}%}`
