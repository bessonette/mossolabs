/**
 * Guards for every value a pop-up document carries into HTML or CSS. A document is data from
 * the API (checked for shape by the server's PuckDocument, not for meaning), so nothing in it
 * reaches a style sheet or an attribute without passing one of these. Each returns a safe
 * value or the fallback, never the input unchecked.
 */

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i
/**
 * Font stacks: comma-separated names, each bare (`Arial`, `Helvetica Neue`) or in balanced single
 * quotes (`'Instrument Sans'`). Nothing that ends a declaration or leaves a string open.
 */
const FONT_NAME = "(?:'[A-Za-z0-9 -]+'|[A-Za-z0-9 -]+)"
const FONT = new RegExp(`^\\s*${FONT_NAME}(?:\\s*,\\s*${FONT_NAME})*\\s*$`)

/** A hex colour, or `fallback` (often '' for "inherit"). */
export const color = (value: unknown, fallback = ''): string => (typeof value === 'string' && HEX.test(value.trim()) ? value.trim() : fallback)

/** A whole number within [min, max], or `fallback`. */
export function size(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN
  return Number.isFinite(n) ? Math.round(Math.min(max, Math.max(min, n))) : fallback
}

/** One of `options`, or `fallback`. */
export const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback

/** A font stack, or '' (the site's own font). */
export const font = (value: unknown): string => (typeof value === 'string' && value.length <= 200 && FONT.test(value) ? value.trim() : '')

/** A link a visitor may follow: http(s), mailto or tel. Anything else (javascript:, data:, relative) is '#'. */
export function href(value: unknown): string {
  if (typeof value !== 'string') return '#'
  const v = value.trim()
  return /^(?:https?:\/\/|mailto:|tel:)/i.test(v) && !/[\s<>"]/.test(v) ? v : '#'
}

/** An image address: https only (pop-up images are hosted on the client's own servers), or ''. */
export function imageSrc(value: unknown): string {
  if (typeof value !== 'string') return ''
  const v = value.trim()
  return /^https:\/\/[^\s<>"]+$/i.test(v) ? v : ''
}

/** Text for display: a string, or ''. React escapes it; this only drops what is not text. */
export const text = (value: unknown): string => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '')

/** An element id made safe for a class name (Puck's are `Type-uuid`). */
export const idClass = (id: unknown): string => `mp-n-${String(id ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80) || 'x'}`
