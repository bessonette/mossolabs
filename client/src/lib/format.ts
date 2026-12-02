// Formatting shared by every page. Null/undefined always render as an em dash.
// Fixed `en-US` locale so output is the same on every machine (and in tests/screenshots).

const LOCALE = 'en-US'
export const EMPTY = '—'

/** "1,234", or compact "1.2K" / "3.4M" with `{ compact: true }`. */
export function fmtNum(val: number | null | undefined, opts: { compact?: boolean; decimals?: number } = {}): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return EMPTY
  if (opts.compact) {
    const a = Math.abs(val)
    if (a >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`
    if (a >= 1_000) return `${(val / 1_000).toFixed(1)}K`
  }
  return val.toLocaleString(LOCALE, { maximumFractionDigits: opts.decimals ?? 0 })
}

/** "3 workspaces", "1 workspace": the count with thousands separators, then the noun. */
export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n.toLocaleString(LOCALE)} ${n === 1 ? one : many}`

const toDate = (v: string | number | Date | null | undefined): Date | null => {
  if (v === null || v === undefined || v === '') return null
  const d = v instanceof Date ? v : new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

/** "Nov 25, 2026"; `{ time: true }` adds "3:04 PM". Accepts the API's ISO strings. */
export function fmtDate(v: string | number | Date | null | undefined, opts: { time?: boolean } = {}): string {
  const d = toDate(v)
  if (!d) return EMPTY
  return d.toLocaleString(LOCALE, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(opts.time ? { hour: 'numeric', minute: '2-digit' } : {}),
  })
}

const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' })

/**
 * "just now", "5 minutes ago", "yesterday", "in 3 days"; past two weeks either way it falls back
 * to `fmtDate`. Pair it with `title={fmtDate(v, { time: true })}` so the exact time is a hover away.
 */
export function fmtRelative(v: string | number | Date | null | undefined, now: Date = new Date()): string {
  const d = toDate(v)
  if (!d) return EMPTY
  const secs = Math.round((d.getTime() - now.getTime()) / 1000)
  const abs = Math.abs(secs)
  if (abs < 45) return 'just now'
  if (abs < 45 * 60) return rtf.format(Math.round(secs / 60), 'minute')
  if (abs < 22 * 3600) return rtf.format(Math.round(secs / 3600), 'hour')
  if (abs < 14 * 86400) return rtf.format(Math.round(secs / 86400), 'day')
  return fmtDate(d)
}

/**
 * A file size: "512 bytes", "22 KB", "1.4 MB", "12.4 MB". Binary units (1 MB = 1,048,576 bytes), as
 * the API's limits are, so "2 MB" here is the 2 MB the server allows.
 */
export function fmtBytes(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return EMPTY
  const a = Math.abs(val)
  if (a < 1024) return `${fmtNum(val)} ${a === 1 ? 'byte' : 'bytes'}`
  if (a < 1024 * 1024) return `${fmtNum(val / 1024)} KB`
  return `${fmtNum(val / (1024 * 1024), { decimals: 1 })} MB`
}
