/**
 * The compiled email's <head> gets `<base target="_blank">`: the preview iframe is sandboxed
 * without `allow-popups`, so a click on a link in the email then does nothing, instead of
 * loading the link's page inside the preview.
 */
export function withBaseTarget(html: string): string {
  const base = '<base target="_blank">'
  if (/<head\b[^>]*>/i.test(html)) return html.replace(/<head\b[^>]*>/i, (open) => `${open}${base}`)
  return `${base}${html}`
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
export const fileName = (name: string, ext: 'mjml' | 'html') => `${slugify(name) || 'email'}.${ext}`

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
