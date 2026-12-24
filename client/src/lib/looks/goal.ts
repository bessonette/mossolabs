/**
 * How a goal looks in a pop-up, beyond the original bar: its shape, milestones and a supporters
 * line. Pure TypeScript. A goal element saved before these settings has none, which is the
 * original bar, so nothing published changes.
 */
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
