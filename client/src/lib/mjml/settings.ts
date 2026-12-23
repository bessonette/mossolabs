import type { StyleSettings } from '@/lib/api-client/types'

/**
 * Style settings -> variables. A workspace's brand style and a template's overlay are
 * merged (the overlay wins, key by key), laid over DEFAULT_SETTINGS, and flattened into
 * the variables MJML and CSS refer to as `var(--color-primary)`.
 *
 * This folder is the one implementation of assembly. Keep it free of DOM and React so a
 * server-side render (test sends, the planned MCP server) can run the same code in Node.
 */

type Full<T> = { [K in keyof T]-?: NonNullable<T[K]> }

export type ResolvedSettings = {
  colors: Full<NonNullable<StyleSettings['colors']>>
  fonts: { body: string; heading: string; web: { name: string; url: string }[] }
  type: Full<NonNullable<StyleSettings['type']>>
  button: Full<NonNullable<StyleSettings['button']>>
  layout: Full<NonNullable<StyleSettings['layout']>>
  custom: { name: string; value: string }[]
}

/** What an email looks like before a workspace sets anything. `link` follows `primary`. */
export const DEFAULT_SETTINGS = {
  colors: {
    background: '#F4F4F1',
    surface: '#FFFFFF',
    text: '#1A1A1A',
    muted: '#6B6B6B',
    primary: '#1A1A1A',
    on_primary: '#FFFFFF',
  },
  fonts: { body: 'Helvetica, Arial, sans-serif', heading: 'Helvetica, Arial, sans-serif' },
  type: { base_size: 16, line_height: 1.5, h1: 32, h2: 24, h3: 18 },
  button: { radius: 4 },
  layout: { width: 600, gutter: 24 },
} as const

/** Later entries win. Lists (web fonts, custom variables) merge by name. */
const byName = <T extends { name: string }>(...lists: (T[] | undefined)[]): T[] => {
  const map = new Map<string, T>()
  for (const item of lists.flatMap((l) => l ?? [])) map.set(item.name, item)
  return [...map.values()]
}

export function mergeSettings(...layers: (StyleSettings | null | undefined)[]): StyleSettings {
  const out: StyleSettings = {}
  for (const layer of layers) {
    if (!layer) continue
    out.colors = { ...out.colors, ...layer.colors }
    out.type = { ...out.type, ...layer.type }
    out.button = { ...out.button, ...layer.button }
    out.layout = { ...out.layout, ...layer.layout }
    out.fonts = { ...out.fonts, ...layer.fonts, web: byName(out.fonts?.web, layer.fonts?.web) }
    out.custom = byName(out.custom, layer.custom)
  }
  return out
}

export function resolveSettings(...layers: (StyleSettings | null | undefined)[]): ResolvedSettings {
  const s = mergeSettings(DEFAULT_SETTINGS as StyleSettings, ...layers)
  const colors = s.colors as ResolvedSettings['colors']
  return {
    colors: { ...colors, link: s.colors?.link ?? colors.primary },
    fonts: s.fonts as ResolvedSettings['fonts'],
    type: s.type as ResolvedSettings['type'],
    button: s.button as ResolvedSettings['button'],
    layout: s.layout as ResolvedSettings['layout'],
    custom: s.custom ?? [],
  }
}

export type Variables = Record<string, string>

/** The variables a resolved style defines, by name without the leading `--`. */
export function toVariables(s: ResolvedSettings): Variables {
  const vars: Variables = {
    'color-background': s.colors.background,
    'color-surface': s.colors.surface,
    'color-text': s.colors.text,
    'color-muted': s.colors.muted,
    'color-primary': s.colors.primary,
    'color-on-primary': s.colors.on_primary,
    'color-link': s.colors.link,
    'font-body': s.fonts.body,
    'font-heading': s.fonts.heading,
    'size-base': `${s.type.base_size}px`,
    'size-h1': `${s.type.h1}px`,
    'size-h2': `${s.type.h2}px`,
    'size-h3': `${s.type.h3}px`,
    'line-height': String(s.type.line_height),
    'button-radius': `${s.button.radius}px`,
    width: `${s.layout.width}px`,
    gutter: `${s.layout.gutter}px`,
  }
  for (const { name, value } of s.custom) vars[name] = value
  return vars
}

/** A variable an email sets for itself, on top of the styles: `{name: "cta-url", value: "https://…"}` is var(--cta-url). */
export type EmailVariable = { name: string; value: string }

/** Names are lowercase with hyphens, as in the styles' custom variables. */
export const VARIABLE_NAME = /^[a-z][a-z0-9-]*$/

/** The style's variables with the email's own on top (the email wins, name by name). */
export const withEmailVariables = (vars: Variables, own: readonly EmailVariable[] | null | undefined): Variables => {
  const out = { ...vars }
  for (const { name, value } of own ?? []) if (name) out[name] = value ?? ''
  return out
}

const VAR = /var\(\s*--([a-zA-Z0-9_-]+)\s*(?:,\s*([^()]*(?:\([^()]*\)[^()]*)*))?\)/g

/**
 * Replace every `var(--name)` / `var(--name, fallback)` with its value: email clients do
 * not support custom properties, so they are resolved before MJML sees them. An unknown
 * name without a fallback is left as written and reported.
 */
export function resolveVars(text: string, vars: Variables, unknown?: Set<string>): string {
  let out = text
  // A variable's value may itself use var(); three passes is plenty and cannot loop.
  for (let pass = 0; pass < 3 && out.includes('var('); pass++) {
    out = out.replace(VAR, (whole, name: string, fallback?: string) => {
      if (Object.hasOwn(vars, name)) return vars[name]
      if (fallback !== undefined) return fallback.trim()
      unknown?.add(name)
      return whole
    })
  }
  return out
}

/** Replace only the names given; everything else, fallbacks included, is left for a later pass. */
export function resolveOnly(text: string, vars: Variables): string {
  return text.replace(VAR, (whole, name: string) => (Object.hasOwn(vars, name) ? vars[name] : whole))
}

/** Every `var(--name)` in a text, in order, and whether it carries its own fallback. */
export function variableRefs(text: string): { name: string; fallback: boolean; index: number }[] {
  return [...text.matchAll(VAR)].map((m) => ({ name: m[1], fallback: m[2] !== undefined, index: m.index }))
}
