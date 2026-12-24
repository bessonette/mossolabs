import type { Countdown, CountdownAfter, CountdownLook, CountdownMode, Font, Goal, GoalFormat, LiveElementUse } from '@/lib/api-client/types'
import { goalAmount, goalPercent, goalTarget, type CountdownUnits } from '@/lib/embed/live'
import { plural } from '@/lib/format'
import { GIF_FONT_INFO, GIF_FONTS, type GifFont } from '@/lib/looks/countdown'

/**
 * Countdowns and goals on their pages: deadlines entered as a wall-clock time in a chosen zone
 * (stored in UTC), evergreen lengths, and the one-line summaries the lists show.
 */

export const COUNTDOWN_MODE_LABELS: Record<CountdownMode, string> = { deadline: 'To a deadline', evergreen: 'For each visitor' }
export const COUNTDOWN_MODE_DESCRIPTIONS: Record<CountdownMode, string> = {
  deadline: 'Counts down to one moment, the same for everyone.',
  evergreen: 'Starts when a visitor first sees it and runs for a set time. Pop-ups only: emails have no visitor to remember.',
}
export const COUNTDOWN_AFTER_LABELS: Record<CountdownAfter, string> = {
  zero: 'Stay at zero',
  text: 'Show a message',
  hide: 'Hide the countdown',
  hide_popup: 'Hide the pop-up',
}
export const COUNTDOWN_UNIT_LABELS: Record<CountdownUnits, string> = {
  dhms: 'Days, hours, minutes, seconds',
  dhm: 'Days, hours, minutes',
  hms: 'Hours, minutes, seconds',
  ms: 'Minutes, seconds',
}
/** The fonts the email image is drawn in (bundled with the API: CountdownGif::FONTS). */
export const GIF_FONT_LABELS = Object.fromEntries(GIF_FONTS.map((f) => [f, GIF_FONT_INFO[f].label])) as Record<GifFont, string>

/**
 * The fonts an email image's look offers: the bundled ones, the client's uploads, and the one it
 * has if that upload was deleted since (it draws in sans serif until another is chosen).
 */
export function gifFontOptions(uploads: readonly Pick<Font, 'key' | 'name' | 'weight'>[], current: string): { value: string; label: string }[] {
  const options = [
    ...GIF_FONTS.map((f) => ({ value: f as string, label: GIF_FONT_LABELS[f] })),
    ...uploads.map((u) => ({ value: u.key, label: `${u.name}${u.weight !== 400 ? ` ${u.weight}` : ''} (this client’s)` })),
  ]
  return options.some((o) => o.value === current) || !/^u:\d+$/.test(current) ? options : [...options, { value: current, label: 'A deleted font (drawn in sans serif)' }]
}
export { GIF_FONTS }
export const GIF_LAYOUTS = ['plain', 'units', 'digits'] as const satisfies readonly CountdownLook['layout'][]
export const GIF_LAYOUT_LABELS: Record<CountdownLook['layout'], string> = { plain: 'Numbers only', units: 'A tile per unit', digits: 'A tile per digit' }

/** The client's brand colours for a countdown image (`gifBrandColours`); `accent` colours a preset's digits. */
export type GifBrand = Partial<Pick<CountdownLook, 'background' | 'color' | 'label_color'> & { accent: string }>

/**
 * A countdown image's colours from the client's brand: its surface, text and muted colours (the
 * image usually sits in the email's content), and its primary colour as the accent. Only those
 * written as hex; #abc becomes #AABBCC.
 */
export function gifBrandColours(colors: { surface?: string; text?: string; muted?: string; primary?: string }): GifBrand {
  const hex = (v?: string) => {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v?.trim() ?? '')
    if (!m) return undefined
    const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]
    return `#${h.toUpperCase()}`
  }
  const out = { background: hex(colors.surface), color: hex(colors.text), label_color: hex(colors.muted), accent: hex(colors.primary) }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined))
}
export const GOAL_FORMAT_LABELS: Record<GoalFormat, string> = { number: 'Number (1,240)', currency: 'Money ($1,240)' }

export const DURATION_UNITS = { minutes: 60, hours: 3600, days: 86_400 } as const
export type DurationUnit = keyof typeof DURATION_UNITS

/** A duration in seconds as the largest whole unit: [15, 'minutes'], [2, 'days']. */
export function splitDuration(seconds: number): [number, DurationUnit] {
  for (const unit of ['days', 'hours'] as const) {
    if (seconds >= DURATION_UNITS[unit] && seconds % DURATION_UNITS[unit] === 0) return [seconds / DURATION_UNITS[unit], unit]
  }
  return [Math.round(seconds / 60), 'minutes']
}

/** "15 minutes", "2 days". */
export function durationText(seconds: number): string {
  const [n, unit] = splitDuration(seconds)
  return plural(n, unit.slice(0, -1))
}

/** The time zones the browser knows, with UTC first; falls back to a short list. */
export function timeZones(): string[] {
  try {
    return ['UTC', ...Intl.supportedValuesOf('timeZone').filter((z) => z !== 'UTC')]
  } catch {
    return ['UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Europe/London', 'Europe/Paris', 'Asia/Tokyo', 'Australia/Sydney']
  }
}

/** The browser's own zone (the default for a new deadline). */
export const localZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

/** How far `zone`'s wall clock is ahead of UTC at instant `t`, in ms. */
function offset(t: number, zone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
      .formatToParts(new Date(t))
      .map((p) => [p.type, Number(p.value)]),
  )
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - Math.floor(t / 1000) * 1000
}

/** `2027-01-31T23:59` on the clocks of `zone` → the instant, ISO 8601 UTC. Null for a value that is not a date and time. */
export function zonedToUtc(local: string, zone: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local)
  if (!m) return null
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])
  // Twice: the offset at the first guess can differ across a daylight-saving change.
  const first = wall - offset(wall, zone)
  return new Date(wall - offset(first, zone)).toISOString()
}

/** An instant → `YYYY-MM-DDTHH:mm` on the clocks of `zone` (for a datetime-local input). */
export function utcToZoned(iso: string, zone: string): string {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return ''
  return new Date(t + offset(t, zone)).toISOString().slice(0, 16)
}

/** "Ends 31 Jan 2027, 23:59 (America/New_York)" or "15 minutes for each visitor". */
export function countdownSummary(c: Pick<Countdown, 'mode' | 'ends_at' | 'timezone' | 'duration'>, now = Date.now()): string {
  if (c.mode === 'evergreen') return `${durationText(c.duration ?? 0)} for each visitor`
  if (!c.ends_at) return 'No deadline'
  const when = new Intl.DateTimeFormat('en-GB', { timeZone: c.timezone, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(c.ends_at))
  return `${Date.parse(c.ends_at) <= now ? 'Ended' : 'Ends'} ${when} (${c.timezone.replaceAll('_', ' ')})`
}

export const countdownEnded = (c: Pick<Countdown, 'mode' | 'ends_at'>, now = Date.now()): boolean =>
  c.mode === 'deadline' && !!c.ends_at && Date.parse(c.ends_at) <= now

/** "1,240 of 5,000 (24%)", money when the goal is; past the target, of the stretch target it runs to now. */
export const goalSummary = (g: Pick<Goal, 'current' | 'target' | 'format' | 'currency'> & Partial<Pick<Goal, 'start' | 'stretch'>>): string =>
  `${goalAmount(g.current, g)} of ${goalAmount(goalTarget(g), g)} (${Math.floor(goalPercent(g) * 100)}%)`

/** "Not used", "2 pop-ups, 1 live". */
export function usedByText(used: readonly LiveElementUse[]): string {
  if (used.length === 0) return 'Not used'
  const live = used.filter((u) => u.live).length
  return live ? `${plural(used.length, 'pop-up')}, ${live} live` : plural(used.length, 'pop-up')
}
