import { test, expect, api, createUser, injectToken, uid } from './fixtures'
import type { Page } from '@playwright/test'

// The task board: the agency's (every client) and a client's (one), with To do, In progress and
// Done. A card moves by drag and drop or from its menu (the keyboard's way). Fresh agency each test.

type Owner = Awaited<ReturnType<typeof createUser>>

async function clientWithTasks(owner: Owner, tasks: { title: string; stage?: string }[]) {
  const ws = await api(owner.token, 'POST', `/agencies/${owner.agency.slug}/workspaces`, { name: `Client ${uid()}` })
  const base = `/agencies/${owner.agency.slug}/workspaces/${ws.slug}`
  const project = await api(owner.token, 'POST', `${base}/projects`, { name: `Launch ${uid()}` })
  for (const t of tasks) await api(owner.token, 'POST', `${base}/projects/${project.id}/tasks`, t)
  return { slug: String(ws.slug), name: String(ws.name), project: { id: Number(project.id), name: String(project.name) } }
}

const column = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const card = (page: Page, title: string) => page.getByRole('listitem').filter({ has: page.getByText(title, { exact: true }) })

test('move tasks on the agency board by dragging and from the keyboard, and filter it', async ({ page }) => {
  const owner = await createUser()
  const aurora = await clientWithTasks(owner, [{ title: 'Write the intro', stage: 'copy' }, { title: 'Design the header', stage: 'design' }])
  const fjord = await clientWithTasks(owner, [{ title: 'Shoot the range' }])
  await injectToken(page, owner.token)
  await page.goto(`/a/${owner.agency.slug}`)
  await page.getByRole('navigation').getByRole('link', { name: 'Tasks' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible()
  await expect(page.getByText('3 open tasks, and what was done in the last 14 days.')).toBeVisible()
  await expect(column(page, 'To do').getByRole('listitem')).toHaveCount(3)
  await expect(card(page, 'Shoot the range')).toContainText(fjord.name)

  // Drag a card to In progress; it stays there after a reload.
  await card(page, 'Write the intro').dragTo(column(page, 'In progress'))
  await expect(column(page, 'In progress').getByText('Write the intro')).toBeVisible()
  await page.reload()
  await expect(column(page, 'In progress').getByText('Write the intro')).toBeVisible()

  // From its menu with the keyboard: the card moves and its menu button keeps the focus.
  const menu = page.getByRole('button', { name: 'Move Shoot the range' })
  await menu.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('menuitem', { name: 'Done' }).focus()
  await page.keyboard.press('Enter')
  await expect(column(page, 'Done').getByText('Shoot the range')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Move Shoot the range' })).toBeFocused()

  // Filters live in the URL: one client, one stage.
  await page.getByRole('search').getByLabel('Client').selectOption({ label: aurora.name })
  await expect(page).toHaveURL(new RegExp(`client=${aurora.slug}`))
  await expect(card(page, 'Shoot the range')).toHaveCount(0)
  await expect(card(page, 'Write the intro')).toBeVisible()
  await page.getByRole('search').getByLabel('Stage').selectOption('design')
  await expect(card(page, 'Write the intro')).toHaveCount(0)
  await expect(card(page, 'Design the header')).toBeVisible()

  // The list: open tasks only, each with its client.
  await page.getByRole('button', { name: 'List' }).click()
  await page.getByRole('search').getByLabel('Stage').selectOption('')
  await expect(page.getByRole('row')).toHaveCount(3) // the header and two open tasks
  await expect(page.getByRole('row', { name: /Write the intro/ })).toContainText('In progress')
  await expect(page.getByRole('row', { name: /Write the intro/ }).getByRole('link')).toHaveText(`${aurora.name} · ${aurora.project.name}`)
})

test('a client’s tasks: the board by default, the list a click away, and status on the project', async ({ page }) => {
  const owner = await createUser()
  const ws = await clientWithTasks(owner, [{ title: 'Write the intro' }, { title: 'Build the email' }])
  await injectToken(page, owner.token)
  await page.goto(`/a/${owner.agency.slug}/w/${ws.slug}/tasks`)

  await expect(column(page, 'To do').getByRole('listitem')).toHaveCount(2)
  await card(page, 'Build the email').dragTo(column(page, 'Done'))
  await expect(column(page, 'Done').getByText('Build the email')).toBeVisible()

  await page.getByRole('button', { name: 'List' }).click()
  await expect(page).toHaveURL(/view=list/)
  await expect(page.getByText('1 open task')).toBeVisible()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: 'Build the email' })).toBeChecked()

  // The project's checklist sets the same status.
  await page.goto(`/a/${owner.agency.slug}/w/${ws.slug}/projects/${ws.project.id}`)
  const saved = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/tasks/'))
  await page.getByLabel('Status of Write the intro').selectOption('in_progress')
  expect((await saved).ok()).toBeTruthy()
  await page.goto(`/a/${owner.agency.slug}/w/${ws.slug}/tasks`)
  await expect(column(page, 'In progress').getByText('Write the intro')).toBeVisible()
})
