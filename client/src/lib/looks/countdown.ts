/**
 * How a countdown looks: one set of settings, read by the pop-up's stylesheet (lib/popups/css.ts),
 * kept as a client's saved looks, and mapped onto the email GIF's own keys (`gifFromStyle`,
 * `styleFromGif`; CountdownGif on the server draws them). Pure
 * TypeScript: no DOM, no React. Every value is checked where it is used (sanitize.ts in a pop-up,
 * the request rules on the server); `countdownStyle()` reads raw props with those guards.
 *
 * A look left unset is today's: a box per unit with the label inside it. So pop-ups published
 * before these settings existed, and emails already sent, keep the look they had.
 */
import type { CountdownLook } from '@/lib/api-client/types'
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

/** A client's saved look, as the pop-up editor and the email dialog offer it (the API's `Look`). */
export interface SavedLook {
  id: number
  name: string
  settings: Partial<CountdownStyle>
}

/** The brand colours a preset is made from (the pop-up's defaults, or the brand style's). */
export interface LookBrand {
  /** The accent: the brand's button colour. */
  accent: string
  /** Text on the panel. */
  text: string
  /** What the countdown sits on (the panel, the email): white tiles on white would not show. */
  surface?: string
}

/** A tile colour that shows on `surface`: white, or a pale grey on a near-white surface. */
export function tileOn(surface = ''): string {
  const h = color(surface).replace('#', '')
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6)
  if (full.length !== 6) return '#ffffff'
  const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16) / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.9 ? '#f1f1ee' : '#ffffff'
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
  const tile = tileOn(brand.surface)
  switch (preset) {
    case 'plain':
      return { ...d }
    case 'tiles':
      return { ...d, layout: 'digits', size: 40, color: brand.accent, background: tile, radius: 4, gap: 16, digitGap: 4, labelSize: 12 }
    case 'flip':
      return { ...d, layout: 'digits', size: 44, color: brand.accent, background: tile, split: true, radius: 4, shadow: true, gap: 18, digitGap: 4, animate: 'flip', labelSize: 12 }
    case 'compact':
      return { ...d, layout: 'digits', size: 20, color: brand.accent, background: tile, split: true, radius: 3, gap: 8, digitGap: 2, labelSize: 8 }
    case 'inline':
      return { ...d, layout: 'inline', size: 20, color: brand.text, gap: 10, separator: 'none', labelSize: 12 }
  }
}

// ---- The email image -------------------------------------------------------------------------

/**
 * The fonts the email image is drawn in (bundled with the API: CountdownGif::FONTS), each with the
 * font stack and weight a website names it by, so a look moves between a pop-up and an email.
 */
export const GIF_FONTS = ['sans', 'serif', 'mono', 'lato', 'lato-black', 'archivo-black', 'anton', 'bebas-neue', 'fjalla-one', 'alfa-slab-one', 'abril-fatface', 'space-mono'] as const satisfies readonly CountdownLook['font'][]
export type GifFont = (typeof GIF_FONTS)[number]
export const GIF_FONT_INFO: Record<GifFont, { label: string; stack: string; weight: number }> = {
  sans: { label: 'Sans serif', stack: '', weight: 700 },
  serif: { label: 'Serif', stack: 'Georgia, serif', weight: 700 },
  mono: { label: 'Monospace', stack: 'monospace', weight: 700 },
  lato: { label: 'Lato Bold', stack: 'Lato, sans-serif', weight: 700 },
  'lato-black': { label: 'Lato Black', stack: 'Lato, sans-serif', weight: 900 },
  'archivo-black': { label: 'Archivo Black', stack: "'Archivo Black', sans-serif", weight: 400 },
  anton: { label: 'Anton (condensed)', stack: 'Anton, sans-serif', weight: 400 },
  'bebas-neue': { label: 'Bebas Neue (condensed capitals)', stack: "'Bebas Neue', sans-serif", weight: 400 },
  'fjalla-one': { label: 'Fjalla One (condensed)', stack: "'Fjalla One', sans-serif", weight: 400 },
  'alfa-slab-one': { label: 'Alfa Slab One (slab serif)', stack: "'Alfa Slab One', serif", weight: 400 },
  'abril-fatface': { label: 'Abril Fatface (display serif)', stack: "'Abril Fatface', serif", weight: 400 },
  'space-mono': { label: 'Space Mono Bold', stack: "'Space Mono', monospace", weight: 700 },
}

const family = (stack: string) =>
  stack
    .split(',')[0]
    .trim()
    .replace(/^'|'$/g, '')
    .toLowerCase()

/** The bundled font closest to a website's font stack: the same family, else serif, monospace or sans serif. */
export function gifFont(stack: string, weight: number): GifFont {
  const name = family(stack)
  if (name === 'lato') return weight >= 800 ? 'lato-black' : 'lato'
  const same = GIF_FONTS.find((f) => GIF_FONT_INFO[f].stack !== '' && family(GIF_FONT_INFO[f].stack) === name)
  if (same) return same
  if (/^(serif|georgia|times|times new roman|garamond|playfair display)$/.test(name)) return 'serif'
  if (/^(monospace|courier|courier new|menlo|consolas|ui-monospace)$/.test(name)) return 'mono'
  return 'sans'
}

/** #abc or #aabbccdd as the email image takes a colour: #AABBCC. */
const hex6 = (hex: string): string => {
  const h = hex.replace('#', '')
  return `#${(h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6)).toUpperCase()}`
}

/**
 * A look on a countdown's email image: its tiles, colours, corners and font. What only an email has
 * (its width, units, labels, the colour around the clock) stays the image's; what only a website
 * has (motion, sizes in pixels) has no place in it. A look without tiles is the image's original
 * look: numbers on the background, colons between.
 */
export function gifFromStyle(s: CountdownStyle, gif: CountdownLook): CountdownLook {
  const tiles = s.background !== '' && s.layout !== 'inline'
  return {
    ...gif,
    layout: !tiles ? 'plain' : s.layout === 'digits' ? 'digits' : 'units',
    font: gifFont(s.font, s.weight),
    tile: tiles ? hex6(s.background) : gif.tile,
    color: s.color ? hex6(s.color) : gif.color,
    label_color: s.labelColor ? hex6(s.labelColor) : gif.label_color,
    split: tiles && s.split,
    radius: s.radius,
    border: tiles && s.border ? hex6(s.border) : null,
    shadow: tiles && s.shadow,
    separator: tiles ? s.separator : 'colon',
    gap: tiles ? Math.min(32, s.gap) : null,
    digit_gap: Math.min(12, s.digitGap),
  }
}

/** An email image's look as one a pop-up can take (and a saved look keeps). */
export function styleFromGif(g: CountdownLook): CountdownStyle {
  const font = GIF_FONT_INFO[g.font] ?? GIF_FONT_INFO.sans
  const tiles = g.layout !== 'plain'
  return {
    ...COUNTDOWN_STYLE_DEFAULTS,
    layout: g.layout === 'plain' ? 'units' : g.layout,
    font: font.stack,
    weight: font.weight,
    size: tiles ? 40 : 32,
    color: g.color.toLowerCase(),
    background: tiles ? g.tile.toLowerCase() : '',
    split: tiles && g.split,
    radius: g.radius,
    border: tiles && g.border ? g.border.toLowerCase() : '',
    shadow: tiles && g.shadow,
    gap: g.gap ?? 16,
    digitGap: g.digit_gap,
    separator: g.separator,
    labelSize: 12,
    labelColor: g.label_color.toLowerCase(),
  }
}

/** "A tile per digit, split, rounded, shadow": what a saved look is, in a line. */
export function lookSummary(s: CountdownStyle): string {
  const tiles = s.background !== '' && s.layout !== 'inline'
  const parts = [CD_LAYOUT_LABELS[s.layout]]
  if (tiles && s.split) parts.push('split')
  if (tiles && s.radius > 0) parts.push('rounded')
  if (tiles && s.border) parts.push('bordered')
  if (tiles && s.shadow) parts.push('shadow')
  if (s.separator === 'colon') parts.push('colons')
  if (s.animate !== 'none') parts.push(`${CD_ANIMATION_LABELS[s.animate].toLowerCase()} on the site`)
  return parts.join(', ')
}
