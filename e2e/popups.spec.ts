import { test, expect, api, createUser, injectToken, uid } from './fixtures'
import type { Page } from '@playwright/test'

// Pop-ups and bars: built in the Puck editor, saved as a Puck document. Each test works in a
// fresh agency (createUser()).

type Owner = Awaited<ReturnType<typeof createUser>>

async function workspaceOf(owner: Owner) {
  const ws = await api(owner.token, 'POST', `/agencies/${owner.agency.slug}/workspaces`, { name: `Client ${uid()}` })
  return { base: `/agencies/${owner.agency.slug}/workspaces/${ws.slug}`, url: `/a/${owner.agency.slug}/w/${ws.slug}` }
}

/** Puck's canvas: the pop-up as a client's page will show it. */
const canvas = (page: Page) => page.frameLocator('iframe#preview-frame')
/** An element in the canvas. Puck makes each one a button (to select it), so find it by its text. */
const element = (page: Page, text: string) => canvas(page).getByRole('button', { name: text, exact: true })
const settings = (page: Page) => page.getByRole('complementary', { name: 'Settings' })

test('create a pop-up, edit it in the canvas, save, and find it as saved', async ({ page }) => {
  const owner = await createUser()
  const ws = await workspaceOf(owner)
  await injectToken(page, owner.token)
  await page.goto(`${ws.url}/popups`)
  await expect(page.getByText('No pop-ups yet')).toBeVisible()

  await page.getByRole('button', { name: 'New pop-up' }).click()
  await page.getByLabel('Name').fill('Winter sale')
  await expect(page.getByText('Centred over the page')).toBeVisible()
  await page.getByRole('button', { name: 'Create pop-up' }).click()

  // The editor opens on the starter document, saved.
  await expect(page.getByLabel('Pop-up name')).toHaveValue('Winter sale')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  const heading = element(page, 'Twenty percent off this week')
  await expect(heading).toBeVisible()

  // Select the heading in the canvas, change its text in Settings.
  await heading.click()
  const text = settings(page).getByRole('textbox', { name: 'Text', exact: true })
  await text.fill('The winter roast is back')
  await expect(element(page, 'The winter roast is back')).toBeVisible()
  await expect(page.getByText('Unsaved changes')).toBeVisible()

  // Make it a bar, and save.
  await page.getByLabel('Kind').selectOption('bar_top')
  await expect(canvas(page).locator('.mp-kind-bar_top')).toBeVisible()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()

  // As saved: the API has it, and a reload shows it.
  const [listed] = await api(owner.token, 'GET', `${ws.base}/popups`)
  const saved = await api(owner.token, 'GET', `${ws.base}/popups/${listed.id}`)
  expect(saved.kind).toBe('bar_top')
  expect(saved.data.content[0].props.text).toBe('The winter roast is back')
  await page.reload()
  await expect(page.getByLabel('Kind')).toHaveValue('bar_top')
  await expect(element(page, 'The winter roast is back')).toBeVisible()

  // Back to the list, and delete it.
  await page.getByRole('link', { name: 'Pop-ups' }).click()
  await expect(page.getByRole('row', { name: /Winter sale/ })).toContainText('Top bar')
  await page.getByRole('button', { name: 'Delete Winter sale' }).click()
  await page.getByRole('button', { name: 'Delete pop-up' }).click()
  await expect(page.getByText('No pop-ups yet')).toBeVisible()
})

test('add an element from the palette by dragging it onto the canvas', async ({ page }) => {
  const owner = await createUser()
  const ws = await workspaceOf(owner)
  const popup = await api(owner.token, 'POST', `${ws.base}/popups`, { name: 'Notice', kind: 'modal' })
  await injectToken(page, owner.token)
  await page.goto(`${ws.url}/popups/${popup.id}`)

  const target = page.locator('.popup-canvas')
  await expect(canvas(page).locator('.mp-panel')).toBeVisible()
  await page.getByRole('complementary', { name: 'Elements' }).getByText('Heading', { exact: true }).dragTo(target, { steps: 20 })
  await expect(element(page, 'Heading')).toBeVisible()
  await page.keyboard.press('ControlOrMeta+s')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  const saved = await api(owner.token, 'GET', `${ws.base}/popups/${popup.id}`)
  expect(saved.data.content.map((n: { type: string }) => n.type)).toEqual(['Heading'])
})
