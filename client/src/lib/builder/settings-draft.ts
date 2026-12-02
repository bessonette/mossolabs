import type { StyleSettings } from '@/lib/api-client/types'

/**
 * Editing a style's settings. A style stores only the keys that are set (unset = inherit), so the
 * form edits a sparse StyleSettings: clearing a field removes its key, and an emptied group goes too.
 */

type Group = Exclude<keyof StyleSettings, 'custom'>
type GroupValue<G extends Group> = NonNullable<StyleSettings[G]>

/** `settings` with `group.key` set to `value`, or removed when `value` is undefined / '' / []. */
export function setSetting<G extends Group, K extends keyof GroupValue<G>>(
  settings: StyleSettings,
  group: G,
  key: K,
  value: GroupValue<G>[K] | undefined,
): StyleSettings {
  const next: Record<string, unknown> = { ...(settings[group] ?? {}) }
  if (isEmpty(value)) delete next[key as string]
  else next[key as string] = value
  const out = { ...settings }
  if (Object.keys(next).length) (out as Record<string, unknown>)[group] = next
  else delete out[group]
  return out
}

/** `settings` with its custom variables replaced (removed when the list is empty). */
export function setCustom(settings: StyleSettings, custom: NonNullable<StyleSettings['custom']>): StyleSettings {
  const out = { ...settings }
  if (custom.length) out.custom = custom
  else delete out.custom
  return out
}

const isEmpty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)

/** Drop nulls, empty strings and emptied groups, as the server does (Style::compact). */
export function compactSettings<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => compactSettings(v)) as T
  if (value === null || typeof value !== 'object') return value
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value)) {
    const c = compactSettings(v)
    if (isEmpty(c)) continue
    if (c && typeof c === 'object' && !Array.isArray(c) && Object.keys(c).length === 0) continue
    out[k] = c
  }
  return out as T
}

/** JSON with sorted object keys, so two settings objects compare by content. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`
  }
  return JSON.stringify(value)
}

export const sameSettings = (a: StyleSettings, b: StyleSettings) =>
  stableStringify(compactSettings(a)) === stableStringify(compactSettings(b))

/** `#abc` → `#aabbcc` (what <input type="color"> needs); anything that isn't a hex colour → null. */
export function toColorInput(hex: string | undefined): string | null {
  if (!hex) return null
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]
  return `#${h.toLowerCase()}`
}
