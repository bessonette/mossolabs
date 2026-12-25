import { test, expect, api, createAgencyUser, createUser, injectToken, uid } from './fixtures'
import type { Page } from '@playwright/test'

// Projects: deliverables (what the client is owed) are tracked apart from tasks (the work).
// Finishing every task of a deliverable flags it, but only an owner or admin signs it off.
// Every test works in a fresh agency (createUser()).

type Owner = Awaited<ReturnType<typeof createUser>>

async function workspaceOf(owner: Owner) {
  const ws = await api(owner.token, 'POST', `/agencies/${owner.agency.slug}/workspaces`, { name: `Client ${uid()}` })
  return { slug: String(ws.slug), name: String(ws.name), base: `/agencies/${owner.agency.slug}/workspaces/${ws.slug}`, url: `/a/${owner.agency.slug}/w/${ws.slug}` }
}

const deliverablesMeter = (page: Page) => page.getByRole('progressbar', { name: 'Deliverables signed off' })
const tasksMeter = (page: Page) => page.getByRole('progressbar', { name: 'Tasks done' })
const deliverable = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

test('create a project from quick entry: each deliverable gets its checklist, dated by stage', async ({ page }) => {
  const owner = await createUser()
  const ws = await workspaceOf(owner)
  await injectToken(page, owner.token)
  await page.goto(`${ws.url}/projects`)
  await expect(page.getByText('No projects yet')).toBeVisible()
  await page.getByRole('link', { name: 'New project' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'New project' })).toBeVisible()
  await page.getByLabel('Name', { exact: true }).fill('Winter appeal')
  await page.getByLabel('Job number').fill('AUR-0142')
  await page.getByLabel('Copy due').fill('2027-03-01')
  await page.getByLabel('Build due').fill('2027-03-08')
  await page.getByLabel('Quick entry').fill('2x email\nDonation form\nPress kit')
  await page.getByRole('button', { name: 'Add 4 deliverables' }).click()

  const rows = page.getByRole('list', { name: 'Deliverables' })
  await expect(rows.getByRole('listitem')).toHaveCount(4)
  await expect(page.getByLabel('Name of deliverable 1')).toHaveValue('Email 1')
  await expect(page.getByLabel('Name of deliverable 2')).toHaveValue('Email 2')
  await expect(page.getByLabel('Kind of deliverable 3')).toHaveValue('form')
  await expect(page.getByLabel('Kind of deliverable 4')).toHaveValue('other')
  // Edit a row and drop another before saving.
  await page.getByLabel('Name of deliverable 2').fill('Thank-you email')
  await page.getByRole('button', { name: 'Remove Press kit' }).click()
  await expect(rows.getByRole('listitem')).toHaveCount(3)

  await page.getByRole('button', { name: 'Create project' }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Winter appeal/ })).toBeVisible()
  await expect(page.getByText('AUR-0142')).toBeVisible()

  const email = deliverable(page, 'Email 1')
  await expect(email.getByRole('checkbox', { name: 'Write the copy' })).toBeVisible()
  await expect(email.getByRole('checkbox', { name: 'QA and internal review' })).toBeVisible()
  // A checklist task takes its stage's date.
  await expect(email.getByLabel('Due date of Write the copy')).toHaveValue('2027-03-01')
  await expect(email.getByLabel('Due date of Build the email')).toHaveValue('2027-03-08')
  await expect(deliverable(page, 'Thank-you email').getByRole('checkbox')).toHaveCount(4)
  await expect(deliverable(page, 'Donation form').getByRole('checkbox', { name: 'Build the form' })).toBeVisible()

  await expect(deliverablesMeter(page)).toHaveAttribute('aria-valuetext', '0 of 3')
  await expect(tasksMeter(page)).toHaveAttribute('aria-valuetext', '0 of 10')
})

test('finishing every task flags a deliverable but does not sign it off; the owner does', async ({ page }) => {
  const owner = await createUser()
  const ws = await workspaceOf(owner)
  const project = await api(owner.token, 'POST', `${ws.base}/projects`, {
    name: 'Welcome series',
    deliverables: [{ name: 'Welcome email', kind: 'email' }, { name: 'Signup form', kind: 'form' }],
  })
  await injectToken(page, owner.token)
  await page.goto(`${ws.url}/projects/${project.id}`)

  const welcome = deliverable(page, 'Welcome email')
  await expect(welcome.getByRole('checkbox')).toHaveCount(4)
  for (const box of await welcome.getByRole('checkbox').all()) await box.check()
  await expect(tasksMeter(page)).toHaveAttribute('aria-valuetext', '4 of 6')

  await expect(welcome.getByRole('list', { name: 'Flags' })).toContainText('Ready for review')
  // All its tasks are done, and still nothing is signed off.
  await expect(deliverablesMeter(page)).toHaveAttribute('aria-valuetext', '0 of 2')
  await expect(welcome.getByLabel('Status of Welcome email')).toHaveValue('planned')

  await welcome.getByRole('button', { name: 'Put in review' }).click()
  await expect(welcome.getByLabel('Status of Welcome email')).toHaveValue('in_review')
  await expect(welcome.getByRole('list', { name: 'Flags' })).toHaveCount(0)
  await expect(deliverablesMeter(page)).toHaveAttribute('aria-valuetext', '0 of 2')

  await welcome.getByRole('button', { name: 'Approve' }).click()
  await expect(welcome.getByLabel('Status of Welcome email')).toHaveValue('approved')
  await expect(deliverablesMeter(page)).toHaveAttribute('aria-valuetext', '1 of 2')
  await expect(welcome).toContainText('Signed off by')

  // Reopening a task of a signed-off deliverable flags that instead.
  await welcome.getByRole('checkbox', { name: 'Build the email' }).uncheck()
  await expect(welcome.getByRole('list', { name: 'Flags' })).toContainText('Open tasks')
  await expect(deliverablesMeter(page)).toHaveAttribute('aria-valuetext', '1 of 2')
})

test('a member puts a deliverable in review but cannot sign it off', async ({ page }) => {
  const owner = await createUser()
  const ws = await workspaceOf(owner)
  const member = await createAgencyUser(owner.agency.slug, owner.token, 'member')
  await api(owner.token, 'PUT', `${ws.base}/members`, { user_ids: [member.id] })
  const project = await api(owner.token, 'POST', `${ws.base}/projects`, {
    name: 'Donation drive',
    deliverables: [{ name: 'Donation form', kind: 'form' }],
  })

  await injectToken(page, member.token)
  await page.goto(`${ws.url}/projects/${project.id}`)
  const form = deliverable(page, 'Donation form')
  await form.getByLabel('Status of Donation form').selectOption('in_review')
  await expect(form.getByRole('button', { name: 'Approve' })).toBeVisible()

  await form.getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByText('Only owners and admins of this agency sign a deliverable off.')).toBeVisible()
  await expect(form.getByLabel('Status of Donation form')).toHaveValue('in_review')
  await expect(deliverablesMeter(page)).toHaveAttribute('aria-valuetext', '0 of 1')

  // The select is no way round it either.
  await form.getByLabel('Status of Donation form').selectOption('delivered')
  await expect(form.getByLabel('Status of Donation form')).toHaveValue('in_review')
  const saved = await api(owner.token, 'GET', `${ws.base}/projects/${project.id}`)
  expect(saved.deliverables[0].status).toBe('in_review')
})

test('clone a project: same deliverables and tasks, nothing done, dates moved', async ({ page }) => {
  const owner = await createUser()
  const ws = await workspaceOf(owner)
  const project = await api(owner.token, 'POST', `${ws.base}/projects`, {
    name: 'Autumn appeal',
    code: 'AUT-1',
    due_on: '2027-03-10',
    stage_dates: { copy: '2027-03-01' },
    deliverables: [{ name: 'Appeal email', kind: 'email', due_on: '2027-03-09' }, { name: 'Appeal page', kind: 'landing_page' }],
  })
  const firstTask = project.deliverables[0].tasks[0]
  await api(owner.token, 'PATCH', `${ws.base}/projects/${project.id}/tasks/${firstTask.id}`, { done: true })

  await injectToken(page, owner.token)
  await page.goto(`${ws.url}/projects/${project.id}`)
  await expect(tasksMeter(page)).toHaveAttribute('aria-valuetext', '1 of 8')
  await page.getByRole('button', { name: 'Clone' }).click()

  const dialog = page.getByRole('dialog', { name: 'Clone this project' })
  await expect(dialog.getByLabel('Name')).toHaveValue('Autumn appeal (copy)')
  await dialog.getByLabel('Name').fill('Spring appeal')
  await dialog.getByLabel('Job number').fill('SPR-1')
  await dialog.getByLabel('Starts later by (days)').fill('7')
  await expect(dialog).toContainText('Due Mar 17, 2027')
  await dialog.getByRole('button', { name: 'Clone project' }).click()

  await expect(page.getByRole('heading', { level: 1, name: /Spring appeal/ })).toBeVisible()
  await expect(page).not.toHaveURL(new RegExp(`/projects/${project.id}$`))
  await expect(page.getByLabel('Project due date')).toHaveValue('2027-03-17')
  await expect(page.getByLabel('Copy due')).toHaveValue('2027-03-08')
  await expect(deliverable(page, 'Appeal email').getByLabel('Due date of Appeal email')).toHaveValue('2027-03-16')
  await expect(deliverable(page, 'Appeal page')).toBeVisible()
  await expect(tasksMeter(page)).toHaveAttribute('aria-valuetext', '0 of 8')
  await expect(deliverablesMeter(page)).toHaveAttribute('aria-valuetext', '0 of 2')

  // Both are in the agency's list, under the client (inside a client the sidebar is the client's: back out first).
  await page.getByRole('navigation', { name: 'Client' }).getByRole('link', { name: 'All clients' }).click()
  await page.getByRole('navigation', { name: 'Agency' }).getByRole('link', { name: 'Projects' }).click()
  const client = page.getByRole('region', { name: ws.name })
  await expect(client.getByRole('link', { name: 'Autumn appeal' })).toBeVisible()
  await expect(client.getByRole('link', { name: 'Spring appeal' })).toBeVisible()
  await page.getByLabel('Status', { exact: true }).selectOption('completed')
  await expect(page).toHaveURL(/status=completed/)
  await expect(page.getByText('No completed projects')).toBeVisible()
})

test('a client’s Tasks: every project’s work in one list, filtered, ticked there and seen on the project', async ({ page }) => {
  const owner = await createUser()
  const ws = await workspaceOf(owner)
  const launch = await api(owner.token, 'POST', `${ws.base}/projects`, {
    name: 'Spring launch',
    code: 'SPR-1',
    deliverables: [{ name: 'Launch email', kind: 'email', checklist: false, tasks: [{ title: 'Write the launch copy', stage: 'copy', due_on: '2020-01-02' }, { title: 'Build the launch email', stage: 'build' }] }],
  })
  const me = await api(owner.token, 'GET', '/user')
  await api(owner.token, 'POST', `${ws.base}/projects/${launch.id}/tasks`, { title: 'Book the kickoff', assignee_id: me.id })
  const paused = await api(owner.token, 'POST', `${ws.base}/projects`, { name: 'Paused job', deliverables: [] })
  await api(owner.token, 'POST', `${ws.base}/projects/${paused.id}/tasks`, { title: 'Paused work' })
  await api(owner.token, 'PATCH', `${ws.base}/projects/${paused.id}`, { status: 'on_hold' })
  await injectToken(page, owner.token)

  await page.goto(`${ws.url}/tasks?view=list`)
  await expect(page.getByRole('heading', { level: 2, name: 'Tasks' })).toBeVisible()
  const table = page.getByRole('table')
  // Active projects only; the overdue one first, undated last.
  await expect(table.getByRole('checkbox')).toHaveCount(3)
  await expect(table.getByRole('row').nth(1)).toContainText('Write the launch copy')
  await expect(table.getByRole('row').nth(1)).toContainText('Launch email')
  await expect(table).not.toContainText('Paused work')

  // Filters live in the URL.
  await page.getByLabel('Assignee').selectOption('me')
  await expect(page).toHaveURL(/assignee=me/)
  await expect(table.getByRole('checkbox')).toHaveCount(1)
  await expect(table).toContainText('Book the kickoff')
  await page.getByLabel('Assignee').selectOption('')
  await page.getByLabel('Overdue only').check()
  await expect(table.getByRole('checkbox')).toHaveCount(1)
  await expect(table).toContainText('Write the launch copy')
  await page.getByLabel('Overdue only').uncheck()

  // Ticked here: gone from Open, listed under Done, ticked on the project.
  await table.getByRole('checkbox', { name: 'Build the launch email' }).check()
  await expect(table.getByRole('checkbox', { name: 'Build the launch email' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(table.getByRole('checkbox', { name: 'Build the launch email' })).toBeChecked()
  await table.getByRole('link', { name: 'Spring launch' }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Spring launch/ })).toBeVisible()
  await expect(deliverable(page, 'Launch email').getByRole('checkbox', { name: 'Build the launch email' })).toBeChecked()
})
