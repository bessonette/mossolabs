/**
 * The fonts a pop-up can use beyond the site's own. Pure TypeScript: the editor, the render and
 * the embed script share it.
 *
 * A pop-up names one of ours by a family no site uses, so it is never confused with a font the
 * site loads itself: `Mosso Anton` (bundled, an open licence) or `Mosso F12` (the client's
 * upload 12), first in a stack whose rest is the fallback: `'Mosso Anton', Anton, sans-serif`.
 * Publishing keeps the ones a pop-up uses (App\Services\Fonts\Fonts::forSite) and the embed
 * script loads them; if a site's policy blocks the file, the fallback shows.
 */
import type { PopupDocument } from './document'
import { nodes } from './nodes'

export const OUR_FAMILY = /^Mosso [A-Za-z0-9 -]+$/

/** The bundled fonts served to sites, by key (App\Services\Fonts\Fonts::WEB lists the same). */
export const WEB_FONTS = [
  { key: 'lato', family: 'Mosso Lato', label: 'Lato Bold', weight: 700, fallback: 'Lato, sans-serif', bytes: 23_040 },
  { key: 'lato-black', family: 'Mosso Lato Black', label: 'Lato Black', weight: 900, fallback: 'Lato, sans-serif', bytes: 22_504 },
  { key: 'archivo-black', family: 'Mosso Archivo Black', label: 'Archivo Black', weight: 400, fallback: "'Archivo Black', sans-serif", bytes: 18_604 },
  { key: 'anton', family: 'Mosso Anton', label: 'Anton (condensed)', weight: 400, fallback: 'Anton, sans-serif', bytes: 18_612 },
  { key: 'bebas-neue', family: 'Mosso Bebas Neue', label: 'Bebas Neue (condensed capitals)', weight: 400, fallback: "'Bebas Neue', sans-serif", bytes: 13_768 },
  { key: 'fjalla-one', family: 'Mosso Fjalla One', label: 'Fjalla One (condensed)', weight: 400, fallback: "'Fjalla One', sans-serif", bytes: 45_228 },
  { key: 'alfa-slab-one', family: 'Mosso Alfa Slab One', label: 'Alfa Slab One (slab serif)', weight: 400, fallback: "'Alfa Slab One', serif", bytes: 19_052 },
  { key: 'abril-fatface', family: 'Mosso Abril Fatface', label: 'Abril Fatface (display serif)', weight: 400, fallback: "'Abril Fatface', serif", bytes: 13_156 },
  { key: 'space-mono', family: 'Mosso Space Mono', label: 'Space Mono Bold', weight: 700, fallback: "'Space Mono', monospace", bytes: 16_724 },
] as const
export type WebFont = (typeof WEB_FONTS)[number]

/** A client's uploaded font, as the editor lists it (FontResource). */
export interface ClientFont {
  id: number
  name: string
  weight: number
  family: string
  url: string
  /** The uploaded file's size, and its WOFF2 copy's for sites (null until it is made). */
  size?: number
  web_size?: number | null
}

/** What a site loads for one of our families. */
export interface SiteFont {
  family: string
  url: string
  weight: number
}

/** The stack a pop-up's CSS gets for a bundled font. */
export const webFontStack = (f: Pick<WebFont, 'family' | 'fallback'>) => `'${f.family}', ${f.fallback}`

/** The stack for a client's upload: ours, then its own name (the site may load it), then sans serif. */
export const clientFontStack = (f: Pick<ClientFont, 'family' | 'name'>) => `'${f.family}', '${f.name}', sans-serif`

/** The first family of a stack, unquoted: `'Mosso Anton', Anton` → `Mosso Anton`. */
export const firstFamily = (stack: string): string =>
  stack
    .split(',')[0]
    .trim()
    .replace(/^'|'$/g, '')

/** Our family at the head of a stack, or null (the site's own font, or none). */
export function ourFamily(stack: unknown): string | null {
  if (typeof stack !== 'string' || stack.trim() === '') return null
  const family = firstFamily(stack)
  return OUR_FAMILY.test(family) ? family : null
}

/** Every font of ours a document names: the panel's fonts and each element's (a countdown's numbers). */
export function fontsUsed(doc: PopupDocument): string[] {
  const out = new Set<string>()
  const add = (v: unknown) => {
    const f = ourFamily(v)
    if (f) out.add(f)
  }
  const root = (doc.root?.props ?? {}) as Record<string, unknown>
  add(root.font)
  add(root.headingFont)
  for (const node of nodes(doc.content ?? [])) add(node.props.font)
  return [...out]
}

/**
 * What the editor loads for those families: bundled ones from the API's `/f/b/{key}.woff2`, the
 * client's from their URLs. Unknown families are left out.
 */
export function siteFonts(families: readonly string[], apiOrigin: string, uploads: readonly ClientFont[]): SiteFont[] {
  return families.flatMap((family): SiteFont[] => {
    const web = WEB_FONTS.find((f) => f.family === family)
    if (web) return [{ family, url: `${apiOrigin}/f/b/${web.key}.woff2`, weight: web.weight }]
    const up = uploads.find((f) => f.family === family)
    return up ? [{ family, url: up.url, weight: up.weight }] : []
  })
}

/** A font's address as the script and the editor take it: http(s), nothing that could end a CSS url(). */
export const fontUrl = (url: unknown): string | null => (typeof url === 'string' && /^https?:\/\/[^\s"'()\\]+$/.test(url) ? url : null)

/**
 * What a visitor's browser fetches for a font a pop-up names: nothing for one the site already
 * loads (`site`), else the file of ours (`ours`, with its size; `pending` while an upload's WOFF2
 * copy is still being made and sites get the larger original). Null for the inherited font ('')
 * or a family of ours that no longer exists.
 */
export type FontDownload = { from: 'site' } | { from: 'ours'; bytes: number | null; pending: boolean }

export function fontDownload(stack: string, uploads: readonly ClientFont[]): FontDownload | null {
  if (stack.trim() === '') return null
  const family = ourFamily(stack)
  if (family === null) return { from: 'site' }
  const web = WEB_FONTS.find((f) => f.family === family)
  if (web) return { from: 'ours', bytes: web.bytes, pending: false }
  const up = uploads.find((f) => f.family === family)
  if (!up) return null
  return up.web_size != null ? { from: 'ours', bytes: up.web_size, pending: false } : { from: 'ours', bytes: up.size ?? null, pending: true }
}
