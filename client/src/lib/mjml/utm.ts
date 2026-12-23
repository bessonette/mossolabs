/**
 * Campaign tracking: the utm_ parameters an email adds to its links, set once for the email.
 * A parameter a link already carries is kept, so one link can still say its own
 * `utm_content`. Only http(s) links are tagged: not mailto:, tel:, anchors, or an address
 * that is nothing but an ESP tag.
 */
export const UTM_KEYS = ['source', 'medium', 'campaign', 'term', 'content'] as const
export type UtmKey = (typeof UTM_KEYS)[number]
export type Utm = { [K in UtmKey]?: string | null }

/** The parameters to add, in order: only those with a value. */
export function utmParams(utm: Utm | null | undefined): [string, string][] {
  return UTM_KEYS.flatMap((k) => {
    const v = utm?.[k]?.trim()
    return v ? [[`utm_${k}`, v] as [string, string]] : []
  })
}

export const hasUtm = (utm: Utm | null | undefined): utm is Utm => utmParams(utm).length > 0

/** Enough to keep a value inside its parameter. An ESP tag ({{ campaign }}, *|CAMPAIGN|*) stays readable. */
const encode = (v: string) =>
  v.replace(/[\s&#=?"<>+]/g, (c) => (/\s/.test(c) ? '%20' : `%${c.charCodeAt(0).toString(16).toUpperCase()}`))

/**
 * `url` with the parameters it does not have yet, before its #fragment. `amp` is how this
 * text writes an ampersand: `&amp;` inside an attribute, `&` in a decoded address.
 */
export function tagUrl(url: string, utm: Utm | null | undefined, amp: '&' | '&amp;' = '&'): string {
  if (!/^\s*https?:\/\//i.test(url)) return url
  // A "#" that starts a fragment, not one inside an entity (&#38;).
  const hash = url.search(/(?<!&)#/)
  const base = hash === -1 ? url : url.slice(0, hash)
  const add = utmParams(utm).filter(([key]) => !new RegExp(`[?&;]${key}=`).test(base))
  if (!add.length) return url
  const query = add.map(([key, value]) => `${key}=${encode(value)}`).join(amp)
  const joiner = !base.includes('?') ? '?' : /[?&]$|&amp;$/.test(base) ? '' : amp
  return base + joiner + query + (hash === -1 ? '' : url.slice(hash))
}

const HREF = /\bhref(\s*=\s*)(?:"([^"]*)"|'([^']*)')/g

/** Tag every link in the body of assembled MJML (the head's hrefs are fonts and stylesheets). */
export function tagLinks(mjml: string, utm: Utm | null | undefined): string {
  const body = mjml.search(/<mj-body\b/)
  if (body === -1 || !hasUtm(utm)) return mjml
  return (
    mjml.slice(0, body) +
    mjml.slice(body).replace(HREF, (_whole, eq: string, double?: string, single?: string) => {
      const quote = double !== undefined ? '"' : "'"
      return `href${eq}${quote}${tagUrl(double ?? single ?? '', utm, '&amp;')}${quote}`
    })
  )
}
