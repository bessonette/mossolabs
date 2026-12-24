import type { Countdown } from '@/lib/api-client/types'

// Which URL a `countdown:slug` becomes. A countdown's image is drawn by the API at each open, so
//   - in the app (the editor's preview, QA's view of it) it is the preview image: banded, not counted;
//   - in an export it is the live image, which is counted (and billed on the views meter).
// An evergreen countdown has neither (null): it counts from a visitor's first view, which an
// email cannot know, and assemble() warns.

export type CountdownLinks = Pick<Countdown, 'slug' | 'gif_url' | 'preview_gif_url'>
/** What the Build view lists a countdown by (the palette, the image field). */
export type BuilderCountdown = Pick<Countdown, 'id' | 'name' | 'slug' | 'mode' | 'ends_at' | 'timezone' | 'duration' | 'gif'>

/** The countdowns an email can show: those to a deadline. */
export const emailCountdowns = <T extends Pick<Countdown, 'mode'>>(countdowns: readonly T[]): T[] => countdowns.filter((c) => c.mode === 'deadline')
export type CountdownUrl = { slug: string; url: string | null }

/** How MJML refers to a countdown: `countdown:winter-sale`. */
export const countdownRef = (slug: string) => `countdown:${slug}`

/** The tag to paste in an email: the image at the width it is drawn for. */
export const countdownTag = (c: Pick<Countdown, 'slug' | 'name' | 'gif'>) =>
  `<mj-image src="${countdownRef(c.slug)}" width="${c.gif.width}px" alt="${c.name.replace(/[&"<]/g, (ch) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;' })[ch]!)}" />`

/** The editor's preview: each countdown's banded preview image. */
export const previewCountdownUrls = (countdowns: readonly CountdownLinks[]): CountdownUrl[] =>
  countdowns.map((c) => ({ slug: c.slug, url: c.preview_gif_url }))

/** An export: each countdown's live image. */
export const exportCountdownUrls = (countdowns: readonly CountdownLinks[]): CountdownUrl[] =>
  countdowns.map((c) => ({ slug: c.slug, url: c.gif_url }))
