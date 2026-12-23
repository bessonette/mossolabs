import { createContext } from 'react'
import type { EmbedCountdown, EmbedGoal } from '@/lib/embed/contract'

/**
 * Countdowns and goals ("live elements") in a pop-up. The pop-up names one by id; what it shows
 * comes from the countdown or goal as it is now, so it changes without a publish:
 * - published (render.tsx): only its place, with `data-mp-countdown` / `data-mp-goal`. No
 *   provider here, so no numbers: the embed script fills them in from the config;
 * - in the editor: the workspace's countdowns and goals come through `LiveContext`, and the
 *   canvas shows them as the site will (ticking).
 */
export interface LiveData {
  /** With a name in the editor (its pickers list them). */
  countdowns: readonly (EmbedCountdown & { name?: string })[]
  goals: readonly (EmbedGoal & { name?: string })[]
}

export const LiveContext = createContext<LiveData | null>(null)

/** A positive whole id, or null (an element whose countdown or goal is not chosen yet). */
export const liveId = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null)

export const DEFAULT_GOAL_TEXT = '{current} raised of {target}'
