/** Small pure helpers for the publishing screens (the Website card, the display rules dialog). */

/** One host, or `*.host` for it and its subdomains (UpdateWorkspaceRequest checks the same). */
export const DOMAIN = /^(\*\.)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i
export const DOMAINS_MAX = 20

/** The textarea's lines as the API wants them: trimmed, lowercase, no blanks or repeats. */
export const parseDomains = (text: string): string[] => [
  ...new Set(
    text
      .split(/[\s,]+/)
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean),
  ),
]

/** The first entry that is not a domain we accept (`*.com` is too wide), if any. */
export const badDomain = (domains: string[]): string | undefined => domains.find((d) => !DOMAIN.test(d) || /^\*\.[^.]+$/.test(d))

/** The script tag a client's site adds once, before `</body>`. */
export const embedSnippet = (embedUrl: string, key: string) => `<script src="${embedUrl}/loader.js" data-site="${key}" async></script>`

/** The paths textarea as the API wants them: one per line, each starting with `/`, at most 20. */
export const parsePaths = (text: string): string[] =>
  [...new Set(text.split(/\s+/).map((p) => p.trim()).filter(Boolean).map((p) => (p.startsWith('/') ? p : `/${p}`)))].slice(0, 20)

/** An ISO time as a `datetime-local` value, in the browser's time zone. */
export const toLocalInput = (iso: string | null): string => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** A `datetime-local` value (the browser's time zone) as an ISO time in UTC, or null. */
export const fromLocalInput = (value: string): string | null => {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** Clicks per view as a percentage, or a dash before anything was seen. */
export const clickRate = (views: number, clicks: number) => (views === 0 ? '—' : `${((clicks / views) * 100).toFixed(1)}%`)
