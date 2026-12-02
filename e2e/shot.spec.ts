import { mkdirSync } from 'node:fs'
import { test, expect, apiLogin, injectToken, type UserKey } from './fixtures'

// Screenshot helper so Claude (or anyone) can *see* a page.
//
//   npm run shot -- /a/northwind-studio                   # as admin (sees every workspace)
//   SHOT_USER=member npm run shot -- /a/northwind-studio  # as another seeded user (see USERS in fixtures.ts)
//   SHOT_USER=none   npm run shot -- /login     # logged out
//   SHOT_THEME=dark  npm run shot -- /agencies   # dark theme (set before load, so no transition is caught mid-way)
//   SHOT_FULL=1      npm run shot -- /agencies   # full page instead of the 1280x800 viewport
//   SHOT_CLICK=Delete npm run shot -- /a/northwind-studio/w/aurora-coffee  # click a tab or button (by name) first
//   SHOT_SCROLL='Some text' …                   # then scroll that text into view
//   SHOT_NAME=activity …                        # file name suffix (several shots of one path)
//
// Writes e2e/screenshots/<path-slug>[-<SHOT_NAME>].png.
const target = process.env.SHOT_PATH
test.skip(!target, 'set SHOT_PATH (or use `npm run shot -- /path`)')

test('screenshot', async ({ page }) => {
  const user = (process.env.SHOT_USER ?? 'admin') as UserKey | 'none'
  if (user !== 'none') await injectToken(page, await apiLogin(user))

  if (process.env.SHOT_THEME) await page.addInitScript((t) => localStorage.setItem('theme', t), process.env.SHOT_THEME)

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(target!)
  await page.waitForLoadState('networkidle')
  if (process.env.SHOT_CLICK) {
    // A tab or button by its name, e.g. SHOT_CLICK=Activity.
    const name = process.env.SHOT_CLICK
    await page.getByRole('tab', { name }).or(page.getByRole('button', { name })).first().click()
    await page.waitForLoadState('networkidle')
  }
  if (process.env.SHOT_SCROLL) await page.getByText(process.env.SHOT_SCROLL).first().scrollIntoViewIfNeeded()

  mkdirSync('e2e/screenshots', { recursive: true })
  const slug = target!.replace(/^\//, '').replace(/[^a-z0-9]+/gi, '-') || 'index'
  const file = `e2e/screenshots/${slug}${process.env.SHOT_NAME ? `-${process.env.SHOT_NAME}` : ''}.png`
  await page.screenshot({ path: file, fullPage: !!process.env.SHOT_FULL })
  console.log(`\n  screenshot -> ${file}\n`)
  expect(true).toBe(true)
})
