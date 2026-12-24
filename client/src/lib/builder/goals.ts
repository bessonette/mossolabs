import type { Goal } from '@/lib/api-client/types'

// Which URL a `goal:slug` becomes. A goal's image is drawn by the API at each open, so
//   - in the app (the editor's preview, QA's view of it) it is the preview image: banded, not counted;
//   - in an export it is the live image, which is counted (and billed on the views meter).

export type GoalLinks = Pick<Goal, 'slug' | 'image_url' | 'preview_image_url'>
/** What the Build view lists a goal by (the palette, the image field). */
export type BuilderGoal = Pick<Goal, 'id' | 'name' | 'slug' | 'current' | 'target' | 'format' | 'currency' | 'start' | 'stretch' | 'image'>
export type GoalUrl = { slug: string; url: string }

/** How MJML refers to a goal: `goal:food-bank`. */
export const goalRef = (slug: string) => `goal:${slug}`

/** The tag to paste in an email: the image at the width it is drawn for. */
export const goalTag = (g: Pick<Goal, 'slug' | 'name' | 'image'>) =>
  `<mj-image src="${goalRef(g.slug)}" width="${g.image.width}px" alt="${g.name.replace(/[&"<]/g, (ch) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;' })[ch]!)}" />`

/** The editor's preview: each goal's banded preview image. */
export const previewGoalUrls = (goals: readonly GoalLinks[]): GoalUrl[] => goals.map((g) => ({ slug: g.slug, url: g.preview_image_url }))

/** An export: each goal's live image. */
export const exportGoalUrls = (goals: readonly GoalLinks[]): GoalUrl[] => goals.map((g) => ({ slug: g.slug, url: g.image_url }))
