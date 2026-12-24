import type { Asset } from '@/lib/api-client/types'
import { assemble, referencedAssets, type AssembleInput, type AssembleWarning } from '@/lib/mjml'
import { exportCountdownUrls, type CountdownLinks } from './countdowns'
import { exportGoalUrls, type GoalLinks } from './goals'

// Which URL an `asset:name` becomes. The rule: we host a workspace's images while its emails are
// built, never for sending. So
//   - in the app (the editor's preview) it is the clean image, behind a signed link that lasts an hour;
//   - in an export it is the client's own host (`image_base_url`) when the workspace has one, else
//     the public URL, which carries a "preview image" band. Never the signed link: it expires.

export type AssetUrl = { name: string; url: string }

/** The tag "Insert image" puts in the MJML. */
export const imageTag = (name: string) => `<mj-image src="asset:${name}" alt="" />`

/** How MJML refers to an image: `asset:hero.jpg`. */
export const assetRef = (name: string) => `asset:${name}`

/** The editor's preview: each image's clean, signed `url`. */
export const previewAssetUrls = (assets: readonly Pick<Asset, 'name' | 'url'>[]): AssetUrl[] =>
  assets.map((a) => ({ name: a.name, url: a.url }))

/** `https://cdn.client.com/email/` + `hero.jpg` → `https://cdn.client.com/email/hero.jpg`. */
export const hostedImageUrl = (base: string, name: string) => `${base.trim().replace(/\/+$/, '')}/${name}`

export type ExportAssetUrls = {
  assets: AssetUrl[]
  /** No image host is set: the URLs are the public, banded ones. */
  banded: boolean
}

/** The URLs an export uses: the workspace's image host when set, else the public banded copies. */
export function exportAssetUrls(
  assets: readonly Pick<Asset, 'name' | 'public_url'>[],
  imageBaseUrl: string | null | undefined,
): ExportAssetUrls {
  const base = imageBaseUrl?.trim()
  if (base) return { assets: assets.map((a) => ({ name: a.name, url: hostedImageUrl(base, a.name) })), banded: false }
  return { assets: assets.map((a) => ({ name: a.name, url: a.public_url })), banded: true }
}

export type ExportAssembly = {
  mjml: string
  warnings: AssembleWarning[]
  /** The workspace images the email shows (after blocks and styles are pulled in). */
  images: string[]
  /** It shows at least one image, and those carry the preview band (no image host is set). */
  banded: boolean
}

/**
 * Assemble an email for export (no `keepLines`), its images resolved by `exportAssetUrls` and its
 * countdowns and goals to their live images (`source.countdowns` and `source.goals`, the
 * preview's, are replaced).
 */
export function assembleForExport(
  source: Omit<AssembleInput, 'keepLines' | 'assets'>,
  assets: readonly Pick<Asset, 'name' | 'public_url'>[],
  imageBaseUrl: string | null | undefined,
  countdowns: readonly CountdownLinks[] = [],
  goals: readonly GoalLinks[] = [],
): ExportAssembly {
  // Unresolved, every reference is still `asset:name`, including those from blocks and styles.
  const known = new Set(assets.map((a) => a.name))
  const images = referencedAssets(assemble({ ...source, assets: [] }).mjml).filter((n) => known.has(n))
  const urls = exportAssetUrls(assets, imageBaseUrl)
  const { mjml, warnings } = assemble({ ...source, assets: urls.assets, countdowns: exportCountdownUrls(countdowns), goals: exportGoalUrls(goals) })
  return { mjml, warnings, images, banded: urls.banded && images.length > 0 }
}

type Signed = Pick<Asset, 'id' | 'public_url' | 'url' | 'url_expires_at'>

/** Keep a signed link while it has at least this long left. */
export const KEEP_SIGNED_URL_MS = 30 * 60_000

/**
 * A refetched image list with the previous signed links kept where the image is the same (same id
 * and public URL: the public URL changes when the file is replaced) and the old link has at least
 * `minLeftMs` to go. Every fetch signs new links, so without this each refetch would re-render
 * every preview for nothing.
 */
export function keepFreshUrls<T extends Signed>(prev: readonly T[] | undefined, next: T[], now = Date.now(), minLeftMs = KEEP_SIGNED_URL_MS): T[] {
  if (!prev) return next
  const old = new Map(prev.map((a) => [a.id, a]))
  return next.map((a) => {
    const p = old.get(a.id)
    if (!p || p.public_url !== a.public_url) return a
    const left = new Date(p.url_expires_at).getTime() - now
    return left >= minLeftMs ? { ...a, url: p.url, url_expires_at: p.url_expires_at } : a
  })
}
