// Preview-only transforms of the compiled email. They style what is looked at, so a `<head>` found
// by a pattern is good enough here; what GUARDS the preview is preview-frame.ts, which is not.
const intoHead = (html: string, extra: string) =>
  /<head\b[^>]*>/i.test(html) ? html.replace(/<head\b[^>]*>/i, (open) => `${open}${extra}`) : `${extra}${html}`

/**
 * The email as a client that blocks images shows it (many do until the reader allows them): what
 * is left is the alt text and the layout holding without the pictures. This is the look of it;
 * the refusal itself is the preview's policy (`previewDocument` with `images: false`), images
 * and backgrounds alike. Preview only.
 */
// `filter: none`: the dark preview turns pictures back the right way round; here only the alt text is
// left, and that has to keep the page's (inverted) colours to stay readable.
export function withImagesOff(html: string): string {
  return intoHead(html, '<style>img { outline: 1px dashed #9a9a9a; outline-offset: -1px; filter: none !important; }</style>')
}

/** The email has styles of its own for dark mode. */
export const declaresDark = (html: string) => /prefers-color-scheme\s*:\s*dark/i.test(html)

export type DarkPreview = {
  html: string
  /** `own`: the email's dark styles, applied. `inverted`: it has none, so its colours are inverted. */
  mode: 'own' | 'inverted'
}

/**
 * The email in dark mode, as far as a preview can say. With its own
 * `@media (prefers-color-scheme: dark)` styles, those apply (Apple Mail and others honour
 * them). Without, clients differ: some leave the email light, some invert it. The preview
 * then shows the inverted case, as an approximation, since that is the one that breaks things.
 */
export function withDarkPreview(html: string): DarkPreview {
  if (declaresDark(html)) {
    return {
      mode: 'own',
      html: html
        .replace(/\(\s*prefers-color-scheme\s*:\s*dark\s*\)/gi, '(min-width: 0)')
        .replace(/\(\s*prefers-color-scheme\s*:\s*light\s*\)/gi, '(max-width: 0)'),
    }
  }
  const invert = 'filter: invert(1) hue-rotate(180deg);'
  return { mode: 'inverted', html: intoHead(html, `<style>html { background: #fff; ${invert} } img, video { ${invert} }</style>`) }
}

/** A block's slug from its name: "Footer (legal)" → "footer-legal". Matches the API's pattern. */
export const BLOCK_SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]*$/
export const BLOCK_SLUG_MAX = 80

export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '-')
    .replace(/^[-_]+|-+$/g, '')
    .slice(0, BLOCK_SLUG_MAX)
    .replace(/-+$/, '')
}

/** The tag that pulls a block into a template or another block. */
export const includeTag = (slug: string) => `<mj-include path="${slug}" />`

/** A file name from a record's name: "December offer" → "december-offer.html". */
export const fileName = (name: string, ext: 'mjml' | 'html' | 'txt') => `${slugify(name) || 'email'}.${ext}`

/** Save `content` as a file through a temporary link (no server round trip). A Blob keeps its own type. */
export function downloadFile(name: string, content: string | Blob, type?: string): void {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
