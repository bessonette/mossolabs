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
  await page.getByRole('button', { name: 'Save', exact: true }).click()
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
  // A countdown added now starts on tiles (one saved before looks keeps its boxes: the test below).
  await page.getByRole('complementary', { name: 'Elements' }).getByText('Countdown', { exact: true }).dragTo(target, { steps: 20 })
  await expect(canvas(page).locator('.mp-countdown')).toHaveClass(/mp-cd-digits/)
  await page.keyboard.press('ControlOrMeta+s')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  const saved = await api(owner.token, 'GET', `${ws.base}/popups/${popup.id}`)
  expect(saved.data.content.map((n: { type: string }) => n.type).sort()).toEqual(['Countdown', 'Heading'])
  expect(saved.data.content.find((n: { type: string }) => n.type === 'Countdown').props).toMatchObject({ layout: 'digits', background: '#f1f1ee' })
})

test('a countdown’s preset sets its look: flip tiles in the canvas, saved with the pop-up', async ({ page }) => {
  const owner = await createUser()
  const ws = await workspaceOf(owner)
  const countdown = await api(owner.token, 'POST', `${ws.base}/countdowns`, { name: 'Match ends', mode: 'deadline', ends_at: new Date(Date.now() + 2 * 86_400_000).toISOString(), after: 'zero' })
  const popup = await api(owner.token, 'POST', `${ws.base}/popups`, {
    name: 'Match',
    kind: 'modal',
    data: {
      // A whole root, as the editor saves one (no brand style here: the fallback defaults).
      root: { props: { background: '#ffffff', color: '#16171a', font: '', headingFont: '', width: 480, padding: 32, align: 'left', close: true } },
      // A countdown saved before looks, as the editor saved one then: every prop it had, none of the look's.
      content: [
        {
          type: 'Countdown',
          props: { id: 'Countdown-1', countdown: countdown.id, units: 'dhms', labels: true, dayLabel: 'Days', hourLabel: 'Hours', minuteLabel: 'Minutes', secondLabel: 'Seconds', size: 28, color: '', labelColor: '', background: '', align: '' },
        },
      ],
    },
  })
  await injectToken(page, owner.token)
  await page.goto(`${ws.url}/popups/${popup.id}`)
  const cd = canvas(page).locator('.mp-countdown')
  await expect(cd).toHaveClass(/mp-cd-boxes/)
  // Its look is written out as it loads, which is no edit.
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await expect(page.getByText('Unsaved changes')).toHaveCount(0)

  await cd.click()
  await settings(page).getByLabel('Preset (sets the look below)').selectOption({ label: 'Flip tiles' })
  await expect(cd).toHaveClass(/mp-cd-digits/)
  await expect(cd).toHaveClass(/mp-cd-split/)
  await expect(cd.locator('[data-mp-unit="d"] .mp-cd-d')).toHaveCount(2)
  // Puck's selects hold each option's value as JSON.
  await expect(settings(page).getByLabel('Layout')).toHaveValue('{"value":"digits"}')
  await expect(settings(page).getByLabel('Preset (sets the look below)')).toHaveValue('{"value":""}')

  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  const saved = await api(owner.token, 'GET', `${ws.base}/popups/${popup.id}`)
  expect(saved.data.content[0].props).toMatchObject({ layout: 'digits', split: true, animate: 'flip', background: '#f1f1ee' })
})

test('a goal’s look saved in the editor is offered to another goal and to the email image', async ({ page }) => {
  const owner = await createUser()
  const ws = await workspaceOf(owner)
  const goal = await api(owner.token, 'POST', `${ws.base}/goals`, { name: 'Food bank', current: 3120, target: 5000, format: 'currency', currency: 'USD' })
  const popup = await api(owner.token, 'POST', `${ws.base}/popups`, {
    name: 'Appeal',
    kind: 'modal',
    data: {
      root: { props: { background: '#ffffff', color: '#16171a', font: '', headingFont: '', width: 480, padding: 32, align: 'left', close: true } },
      content: [
        { type: 'Goal', props: { id: 'Goal-1', goal: goal.id, text: '{left} to go', shape: 'thermometer', milestones: true, barColor: '#c8102e', trackColor: '#f1f1ee', length: 220, height: 14 } },
        { type: 'Goal', props: { id: 'Goal-2', goal: goal.id } },
      ],
    },
  })
  await injectToken(page, owner.token)
  await page.goto(`${ws.url}/popups/${popup.id}`)
  await expect(page.getByText('Unsaved changes')).toHaveCount(0)

  // Saved from the first goal…
  await canvas(page).locator('.mp-n-Goal-1').click()
  await settings(page).getByRole('button', { name: 'Save this look' }).click()
  await settings(page).getByLabel('Look name').fill('Appeal thermometer')
  await settings(page).getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved the look “Appeal thermometer”')).toBeVisible()
  const [look] = await api(owner.token, 'GET', `${ws.base}/looks?kind=goal`)
  expect(look.settings).toMatchObject({ shape: 'thermometer', milestones: true, barColor: '#c8102e', text: '{left} to go', length: 220 })

  // …copied onto the second.
  const second = canvas(page).locator('.mp-n-Goal-2')
  await second.click()
  await expect(second).not.toHaveClass(/mp-goal-thermo/)
  await settings(page).getByLabel('Saved look (sets the look below)').selectOption({ label: 'Appeal thermometer' })
  await expect(second).toHaveClass(/mp-goal-thermo/)
  await expect(settings(page).getByLabel('Saved look (sets the look below)')).toHaveValue('{"value":""}')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  const saved = await api(owner.token, 'GET', `${ws.base}/popups/${popup.id}`)
  expect(saved.data.content[1].props).toMatchObject({ shape: 'thermometer', milestones: true, barColor: '#c8102e', text: '{left} to go', length: 220 })

  // The Goals page lists it, and the email image starts from it (keeping its own width and font).
  await page.goto(`${ws.url}/goals`)
  await expect(page.getByText('Thermometer, milestones')).toBeVisible()
  await page.getByRole('button', { name: 'Email image of Food bank' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Start from a look').selectOption({ label: 'Appeal thermometer' })
  await expect(dialog.getByLabel('Shape')).toHaveValue('thermometer')
  await expect(dialog.getByLabel('Fill', { exact: true })).toHaveValue('#C8102E')
  await expect(dialog.getByLabel('Width (px)', { exact: true })).toHaveValue('480')
})
