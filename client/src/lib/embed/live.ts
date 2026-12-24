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
 * The flip clock (a countdown whose look has `animate: 'flip'`): when a number or digit changes,
 * four layers go over it for FLIP_MS, then away. The old top half folds down onto the new one
 * while the new bottom half unfolds over the old. Each layer is a full copy of the tile clipped to
 * a half (css.ts styles them). The embed script and the editor build the same markup.
 */
export const FLIP_MS = 600
export const FLIP_LAYERS = [
  ['mp-fl-nt', 'new'], // the new top half, uncovered as the flap falls
  ['mp-fl-ob', 'old'], // the old bottom half, covered as the flap lands
  ['mp-fl-ot', 'old'], // the flap: the old top half, folding down
  ['mp-fl-nb', 'new'], // the flap's back: the new bottom half, unfolding
] as const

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

/** What the goal maths reads; a goal from before starts, supporters and stretch targets has none. */
type GoalNumbers = Pick<EmbedGoal, 'current' | 'target'> & Partial<Pick<EmbedGoal, 'start' | 'stretch'>>

/**
 * The target the bar runs to now: the goal's own until it is reached, then the next stretch target
 * above the current amount (the last one once all are passed).
 */
export function goalTarget(g: GoalNumbers): number {
  if (g.current < g.target) return g.target
  const next = (g.stretch ?? []).filter((t) => t > g.target).sort((a, b) => a - b)
  return next.find((t) => t > g.current) ?? next.at(-1) ?? g.target
}

/** Where the bar starts: `start`, kept below the target. */
const goalStart = (g: GoalNumbers): number => Math.max(0, Math.min(g.start ?? 0, g.target - 1))

/** How far the goal is, 0 to 1, from where the bar starts to the target it runs to now (full at or past it). */
export function goalShare(g: GoalNumbers): number {
  const target = goalTarget(g)
  const start = goalStart(g)
  return target > start ? Math.min(1, Math.max(0, (g.current - start) / (target - start))) : 0
}

/**
 * How much of the target the bar runs to now is raised, 0 to 1 (full at or past it), counted from 0
 * whatever the bar's start: the share `{percent}` and the ring show, so it agrees with the amounts.
 */
export function goalPercent(g: GoalNumbers): number {
  const target = goalTarget(g)
  return target > 0 ? Math.min(1, Math.max(0, g.current / target)) : 0
}

/** A milestone on the bar: where (0 to 1), its label, and whether the goal has passed it. */
export interface GoalMark {
  at: number
  label: string
  reached: boolean
}

/** The milestones the bar shows now: those between where it starts and the target it runs to. */
export function goalMarks(g: GoalNumbers & Partial<Pick<EmbedGoal, 'milestones'>>): GoalMark[] {
  const target = goalTarget(g)
  const start = goalStart(g)
  if (target <= start) return []
  return (g.milestones ?? [])
    .filter((m) => m.amount > start && m.amount < target)
    .map((m) => ({ at: (m.amount - start) / (target - start), label: m.label, reached: g.current >= m.amount }))
}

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
export const GOAL_TOKENS = ['{current}', '{target}', '{percent}', '{left}', '{supporters}'] as const

/**
 * A Goal element's text with its tokens filled: `{current}`, `{target}` (the one the bar runs to
 * now), `{percent}` (62%), `{left}` (what is still to go to it, never below zero) and
 * `{supporters}` (1,240). Anything else is left as written. A text that asks for the supporters of
 * a goal that does not count them is '' (so the line is hidden, not "  donors").
 */
export function goalText(template: string, g: Pick<EmbedGoal, 'current' | 'target' | 'format' | 'currency'> & Partial<EmbedGoal>, locale?: string): string {
  const supporters = g.supporters ?? null
  if (supporters === null && template.includes('{supporters}')) return ''
  const target = goalTarget(g)
  const values: Record<string, string> = {
    '{current}': goalAmount(g.current, g, locale),
    '{target}': goalAmount(target, g, locale),
    '{percent}': `${Math.floor(goalPercent(g) * 100)}%`,
    '{left}': goalAmount(Math.max(0, target - g.current), g, locale),
    '{supporters}': new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(supporters ?? 0),
  }
  return template.replace(/\{(?:current|target|percent|left|supporters)\}/g, (t) => values[t])
}

const clsOf = (cls: string) => cls.replace(/[^A-Za-z0-9_-]/g, '')
const pct = (share: number) => Math.round(Math.min(1, Math.max(0, share)) * 1000) / 10

/**
 * A goal's fill, for the element with class `cls` (its `mp-n-…`): rules the editor's canvas and the
 * embed script add to the stylesheet (never a `style` attribute), one at a time. The bar's width (as
 * pop-ups published before shapes read it) and `--mp-p` (0 to 100, for the thermometer's height) run
 * from where the bar starts (`goalShare`); `--mp-t`, for the ring, which has no start to show, is
 * `goalPercent`.
 */
export const goalFillCss = (cls: string, g: GoalNumbers): string[] => {
  const c = clsOf(cls)
  const share = pct(goalShare(g))
  return [`.${c} .mp-goal-fill{width:${share}%}`, `.${c}{--mp-p:${share};--mp-t:${pct(goalPercent(g))}}`]
}

/** Where each milestone sits: across a bar, up a thermometer (`vertical`). The marks are `.mp-goal-mark-{i}`. */
export const goalMarksCss = (cls: string, marks: readonly GoalMark[], vertical: boolean): string[] =>
  marks.map((m, i) => `.${clsOf(cls)} .mp-goal-mark-${i}{${vertical ? 'bottom' : 'left'}:${pct(m.at)}%}`)
