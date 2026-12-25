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
const card = (page: Page, title: string) => page.getByRole('listitem', { name: title, exact: true })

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
  await expect(column(page, 'In progress').getByRole('listitem', { name: 'Write the intro' })).toBeVisible()
  await page.reload()
  await expect(column(page, 'In progress').getByRole('listitem', { name: 'Write the intro' })).toBeVisible()

  // From its menu with the keyboard: the card moves and its menu button keeps the focus.
  const menu = page.getByRole('button', { name: 'Move Shoot the range' })
  await menu.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('menuitem', { name: 'Done' }).focus()
  await page.keyboard.press('Enter')
  await expect(column(page, 'Done').getByRole('listitem', { name: 'Shoot the range' })).toBeVisible()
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
  await expect(column(page, 'Done').getByRole('listitem', { name: 'Build the email' })).toBeVisible()

  await page.getByRole('button', { name: 'List' }).click()
  await expect(page).toHaveURL(/view=list/)
  await expect(page.getByText('1 open task')).toBeVisible()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: 'Build the email' })).toBeChecked()

  // A click on a card opens its project at that task.
  await page.getByRole('button', { name: 'Board' }).click()
  await card(page, 'Write the intro').click()
  await expect(page).toHaveURL(new RegExp(`/projects/${ws.project.id}#task-\\d+$`))
  await expect(page.getByRole('checkbox', { name: 'Write the intro' })).toBeFocused()

  // The project's checklist sets the same status.
  const saved = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/tasks/'))
  await page.getByLabel('Status of Write the intro').selectOption('in_progress')
  expect((await saved).ok()).toBeTruthy()
  await page.goto(`/a/${owner.agency.slug}/w/${ws.slug}/tasks`)
  await expect(column(page, 'In progress').getByRole('listitem', { name: 'Write the intro' })).toBeVisible()
})

test('a task waits on another: set on the project, flagged on the board, never a loop', async ({ page }) => {
  const owner = await createUser()
  const ws = await clientWithTasks(owner, [{ title: 'Write the copy' }, { title: 'Design the email' }, { title: 'Build the email' }])
  await injectToken(page, owner.token)
  const projectUrl = `/a/${owner.agency.slug}/w/${ws.slug}/projects/${ws.project.id}`
  await page.goto(projectUrl)

  await page.getByRole('button', { name: 'What Build the email waits on' }).click()
  // The menu stays open: two quick ticks, both kept (each sends the whole list, in order).
  await page.getByRole('menuitemcheckbox', { name: 'Write the copy' }).click()
  await page.getByRole('menuitemcheckbox', { name: 'Design the email' }).click()
  await expect(page.getByRole('menuitemcheckbox', { name: 'Write the copy' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('menuitemcheckbox', { name: 'Design the email' })).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Escape')
  const build = page.getByRole('listitem').filter({ has: page.getByRole('checkbox', { name: 'Build the email' }) })
  await expect(build).toContainText('Waits on Write the copy, +1')
  await page.waitForLoadState('networkidle')
  await page.reload()
  await expect(build).toContainText('Waits on Write the copy, +1')

  // The other way round would be a loop: offered, but disabled.
  await page.getByRole('button', { name: 'What Write the copy waits on' }).click()
  await expect(page.getByRole('menuitemcheckbox', { name: /Build the email/ })).toBeDisabled()
  await page.keyboard.press('Escape')

  // The board flags it, and "Blocked only" finds it.
  await page.goto(`/a/${owner.agency.slug}/tasks`)
  await expect(card(page, 'Build the email')).toContainText('Waits on Write the copy, +1')
  await page.getByLabel('Blocked only').check()
  await expect(page).toHaveURL(/blocked=true/)
  await expect(card(page, 'Write the copy')).toHaveCount(0)
  await expect(card(page, 'Build the email')).toBeVisible()
  await expect(page.getByRole('region', { name: 'To do' }).getByRole('listitem')).toHaveCount(1)

  // Soft: it moves while blocked. Once the copy is done, it waits on nothing.
  await page.getByLabel('Blocked only').uncheck()
  await card(page, 'Build the email').dragTo(column(page, 'In progress'))
  await expect(column(page, 'In progress').getByRole('listitem', { name: 'Build the email' })).toBeVisible()
  await card(page, 'Write the copy').dragTo(column(page, 'Done'))
  await expect(column(page, 'Done').getByRole('listitem', { name: 'Write the copy' })).toBeVisible()
  await expect(card(page, 'Build the email')).toContainText('Waits on Design the email')
  await expect(card(page, 'Build the email')).not.toContainText('+1')
})
