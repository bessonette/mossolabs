/**
 * How a countdown looks: one set of settings, read by the pop-up's stylesheet (lib/popups/css.ts)
 * and, with the same names in snake_case, by the email GIF (CountdownGif on the server). Pure
 * TypeScript: no DOM, no React. Every value is checked where it is used (sanitize.ts in a pop-up,
 * the request rules on the server); `countdownStyle()` reads raw props with those guards.
 *
 * A look left unset is today's: a box per unit with the label inside it. So pop-ups published
 * before these settings existed, and emails already sent, keep the look they had.
 */
import { color, font, oneOf, size } from '@/lib/popups/sanitize'

/**
 * - `boxes`: a box per unit, its label inside it (the original look).
 * - `units`: a tile per unit's number, the label under the tile.
 * - `digits`: a tile per digit (a departure board), the label under the unit.
 * - `inline`: numbers and labels on one line, for a slim bar.
 */
export const CD_LAYOUTS = ['boxes', 'units', 'digits', 'inline'] as const
export type CountdownLayout = (typeof CD_LAYOUTS)[number]
export const CD_LAYOUT_LABELS: Record<CountdownLayout, string> = {
  boxes: 'A box per unit',
  units: 'A tile per unit',
  digits: 'A tile per digit',
  inline: 'One line',
}

export const CD_SEPARATORS = ['none', 'colon'] as const
export type CountdownSeparator = (typeof CD_SEPARATORS)[number]

/** On a website a changed digit can turn over (`flip`) or drop in (`slide`). Emails never move. */
export const CD_ANIMATIONS = ['none', 'flip', 'slide'] as const
export type CountdownAnimation = (typeof CD_ANIMATIONS)[number]
export const CD_ANIMATION_LABELS: Record<CountdownAnimation, string> = { none: 'None', flip: 'Flip', slide: 'Slide' }

export interface CountdownStyle {
  layout: CountdownLayout
  /** A font stack by name ('' = the pop-up's own font). */
  font: string
  weight: number
  /** The numbers' size in px. */
  size: number
  color: string
  /** The box or tile colour ('' = none). */
  background: string
  /** Tiles with a darker lower half and a line across, like a flip clock. Needs a background. */
  split: boolean
  radius: number
  border: string
  shadow: boolean
  /** Between units, px. */
  gap: number
  /** Between the tiles of one unit's digits, px. */
  digitGap: number
  separator: CountdownSeparator
  animate: CountdownAnimation
  labelSize: number
  labelColor: string
}

export const COUNTDOWN_STYLE_DEFAULTS: CountdownStyle = {
  layout: 'boxes',
  font: '',
  weight: 700,
  size: 28,
  color: '',
  background: '',
  split: false,
  radius: 0,
  border: '',
  shadow: false,
  gap: 8,
  digitGap: 4,
  separator: 'none',
  animate: 'none',
  labelSize: 11,
  labelColor: '',
}

/** The limits every renderer holds a look to (the server's rules say the same). */
export const CD_LIMITS = {
  weight: [400, 900],
  size: [12, 96],
  radius: [0, 24],
  gap: [0, 48],
  digitGap: [0, 16],
  labelSize: [8, 24],
} as const

const WEIGHTS = [400, 500, 600, 700, 800, 900]

/** A look from raw props (a Puck element's, a saved look's): every value guarded, anything missing its default. */
export function countdownStyle(p: Record<string, unknown>): CountdownStyle {
  const d = COUNTDOWN_STYLE_DEFAULTS
  const weight = size(p.weight, ...CD_LIMITS.weight, d.weight)
  return {
    layout: oneOf(p.layout, CD_LAYOUTS, d.layout),
    font: font(p.font),
    weight: WEIGHTS.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best), d.weight),
    size: size(p.size, ...CD_LIMITS.size, d.size),
    color: color(p.color),
    background: color(p.background),
    split: p.split === true,
    radius: size(p.radius, ...CD_LIMITS.radius, d.radius),
    border: color(p.border),
    shadow: p.shadow === true,
    gap: size(p.gap, ...CD_LIMITS.gap, d.gap),
    digitGap: size(p.digitGap, ...CD_LIMITS.digitGap, d.digitGap),
    separator: oneOf(p.separator, CD_SEPARATORS, d.separator),
    animate: oneOf(p.animate, CD_ANIMATIONS, d.animate),
    labelSize: size(p.labelSize, ...CD_LIMITS.labelSize, d.labelSize),
    labelColor: color(p.labelColor),
  }
}

/**
 * `hex` darkened by `amount` (0 to 1) towards black: a split tile's lower half. #RGB or #RRGGBB in,
 * #rrggbb out; the server's CountdownGif does the same sum.
 */
export function shade(hex: string, amount = 0.08): string {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6)
  const n = Number.parseInt(full, 16)
  if (!Number.isFinite(n) || full.length !== 6) return hex
  const k = 1 - Math.min(1, Math.max(0, amount))
  const ch = (shift: number) => Math.round(((n >> shift) & 255) * k)
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`
}

/** The brand colours a preset is made from (the pop-up's defaults, or the brand style's). */
export interface LookBrand {
  /** The accent: the brand's button colour. */
  accent: string
  /** Text on the panel. */
  text: string
}

export const CD_PRESETS = ['plain', 'tiles', 'flip', 'compact', 'inline'] as const
export type CountdownPreset = (typeof CD_PRESETS)[number]
export const CD_PRESET_LABELS: Record<CountdownPreset, string> = {
  plain: 'Plain boxes',
  tiles: 'Tiles',
  flip: 'Flip tiles',
  compact: 'Compact, for a bar',
  inline: 'One line',
}

/** A preset's settings in the brand's colours. Labels, units and alignment are the element's and stay. */
export function countdownPreset(preset: CountdownPreset, brand: LookBrand): CountdownStyle {
  const d = COUNTDOWN_STYLE_DEFAULTS
  switch (preset) {
    case 'plain':
      return { ...d }
    case 'tiles':
      return { ...d, layout: 'digits', size: 40, color: brand.accent, background: '#ffffff', radius: 4, gap: 16, digitGap: 4, labelSize: 12 }
    case 'flip':
      return { ...d, layout: 'digits', size: 44, color: brand.accent, background: '#ffffff', split: true, radius: 4, shadow: true, gap: 18, digitGap: 4, animate: 'flip', labelSize: 12 }
    case 'compact':
      return { ...d, layout: 'digits', size: 20, color: brand.accent, background: '#ffffff', split: true, radius: 3, gap: 8, digitGap: 2, labelSize: 8 }
    case 'inline':
      return { ...d, layout: 'inline', size: 20, color: brand.text, gap: 10, separator: 'none', labelSize: 12 }
  }
}
