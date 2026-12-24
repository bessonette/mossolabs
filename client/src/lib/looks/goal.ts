/**
 * How a goal looks in a pop-up, beyond the original bar: its shape, milestones and a supporters
 * line. Pure TypeScript. A goal element saved before these settings has none, which is the
 * original bar, so nothing published changes.
 */
import { color, oneOf, size, text } from '@/lib/popups/sanitize'

export const GOAL_SHAPES = ['bar', 'segments', 'thermometer', 'ring'] as const
export type GoalShape = (typeof GOAL_SHAPES)[number]
export const GOAL_SHAPE_LABELS: Record<GoalShape, string> = {
  bar: 'Bar',
  segments: 'Segmented bar',
  thermometer: 'Thermometer',
  ring: 'Ring',
}

export interface GoalLook {
  shape: GoalShape
  /** Blocks in a segmented bar. */
  segments: number
  /** A thermometer's height, px. */
  length: number
  /** A ring's width, px. */
  size: number
  /** The fill grows in as the pop-up shows (on the site; not with reduced motion). */
  animate: boolean
  /** Marks along the bar for the goal's milestones (not on a ring). */
  milestones: boolean
  /** A second line, such as "{supporters} donors"; hidden when the goal does not count them. */
  supportersText: string
}

export const GOAL_LOOK_DEFAULTS: GoalLook = {
  shape: 'bar',
  segments: 10,
  length: 200,
  size: 120,
  animate: false,
  milestones: false,
  supportersText: '',
}

export const GOAL_LIMITS = { segments: [2, 20], length: [80, 400], size: [60, 240] } as const

/**
 * A saved goal look (a client's `Look` of kind `goal`): a Goal element's whole look in a pop-up.
 * Using one copies it. The goal's email image takes the keys it shares (`goalImageFromLook`), and
 * "Save as look" there makes one back (`goalLookFromImage`).
 */
export interface GoalLookSettings extends GoalLook {
  text: string
  position: 'above' | 'below'
  height: number
  radius: number
  barColor: string
  trackColor: string
  color: string
}

/** A client's saved goal look, as the editor and the email dialog list it. */
export interface GoalSavedLook {
  id: number
  name: string
  settings: Partial<GoalLookSettings>
}

/** The element's look from its props, every value guarded: what "Save this look" saves. */
export function goalLookOf(p: Record<string, unknown>): GoalLookSettings {
  const d = GOAL_LOOK_DEFAULTS
  return {
    shape: oneOf(p.shape, GOAL_SHAPES, d.shape),
    segments: size(p.segments, ...GOAL_LIMITS.segments, d.segments),
    length: size(p.length, ...GOAL_LIMITS.length, d.length),
    size: size(p.size, ...GOAL_LIMITS.size, d.size),
    animate: p.animate === true,
    milestones: p.milestones === true,
    supportersText: text(p.supportersText).slice(0, 120),
    text: text(p.text).slice(0, 120),
    position: p.position === 'above' ? 'above' : 'below',
    height: size(p.height, 4, 40, 12),
    radius: size(p.radius, 0, 20, 0),
    barColor: color(p.barColor),
    trackColor: color(p.trackColor),
    color: color(p.color),
  }
}

/** A saved look's settings as a Goal element's props (guarded; a key it does not set stays as it is). */
export function goalLookProps(settings: Partial<GoalLookSettings>): Partial<GoalLookSettings> {
  const look = goalLookOf(settings as Record<string, unknown>)
  return Object.fromEntries(Object.entries(look).filter(([k]) => k in settings)) as Partial<GoalLookSettings>
}

/** The goal email image's keys a look sets, beside the image's own (width, font, background, label colour). */
interface GoalImageShared {
  shape: GoalShape
  segments: number
  length: number
  size: number
  milestones: boolean
  height: number
  radius: number
  text: string
  supporters_text: string
  fill: string
  track: string
  color: string
}

/** A saved look onto the email image: what it sets, over `base`. An unset colour keeps the image's. */
export function goalImageFromLook<T extends GoalImageShared>(settings: Partial<GoalLookSettings>, base: T): T {
  const look = goalLookProps(settings)
  const out = { ...base }
  if (look.shape !== undefined) out.shape = look.shape
  for (const k of ['segments', 'length', 'size', 'height', 'radius'] as const) if (look[k] !== undefined) out[k] = look[k]
  if (look.milestones !== undefined) out.milestones = look.milestones
  if (look.text !== undefined && look.text !== '') out.text = look.text
  if (look.supportersText !== undefined) out.supporters_text = look.supportersText
  // The image takes #RRGGBB only (a site's #rgb or alpha colour is left to the image's own).
  const six = (c: string | undefined) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c.toUpperCase() : '')
  if (six(look.barColor)) out.fill = six(look.barColor)
  if (six(look.trackColor)) out.track = six(look.trackColor)
  if (six(look.color)) out.color = six(look.color)
  return out
}

/** The email image's look as one a pop-up's goal can wear (its own keys are left out). */
export function goalLookFromImage(image: GoalImageShared): Partial<GoalLookSettings> {
  return goalLookProps({
    shape: image.shape,
    segments: image.segments,
    length: image.length,
    size: image.size,
    milestones: image.milestones,
    height: image.height,
    radius: Math.min(20, image.radius),
    text: image.text,
    supportersText: image.supporters_text,
    barColor: image.fill,
    trackColor: image.track,
    color: image.color,
  })
}

/** One line about a look, for the saved looks' list: "Thermometer, milestones, grows in". */
export function goalLookSummary(s: Partial<GoalLookSettings>): string {
  const look = goalLookOf(s as Record<string, unknown>)
  const parts: string[] = [GOAL_SHAPE_LABELS[look.shape]]
  if (look.milestones && look.shape !== 'ring') parts.push('milestones')
  if (look.supportersText) parts.push('a supporters line')
  if (look.animate) parts.push('grows in on the site')
  return parts.join(', ')
}
