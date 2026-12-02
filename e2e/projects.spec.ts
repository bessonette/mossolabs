import { test, expect, uid } from './fixtures'

test('create → detail → edit → the activity shows the change → delete', async ({ authedPage: page }) => {
  const name = `E2E project ${uid()}`
  const renamed = `${name} (renamed)`

  // Create
  await page.goto('/projects')
  await page.getByRole('link', { name: 'New project' }).first().click()
  await expect(page).toHaveURL(/\/projects\/new$/)
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Description').fill('Made by the projects spec.')
  await page.getByRole('button', { name: 'Create project' }).click()

  // Detail
  await expect(page).toHaveURL(/\/projects\/\d+$/)
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  await expect(page.getByRole('paragraph').filter({ hasText: 'Made by the projects spec.' })).toBeVisible()
  await expect(page.getByRole('main').getByText('Draft', { exact: true })).toBeVisible()
  const detailUrl = page.url()

  // Edit
  await page.getByRole('link', { name: 'Edit' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Edit project' })).toBeVisible()
  await expect(page.getByLabel('Name')).toHaveValue(name)
  await page.getByLabel('Name').fill(renamed)
  await page.getByLabel('Status').selectOption('active')
  await page.getByRole('button', { name: 'Save changes' }).click()

  // Back on the detail page, with the change in the activity log
  await expect(page).toHaveURL(detailUrl)
  await expect(page.getByRole('heading', { level: 1, name: renamed })).toBeVisible()
  const activity = page.getByRole('list').filter({ hasText: 'updated this project' })
  await expect(activity).toBeVisible()
  const update = activity.getByRole('listitem').first()
  await expect(update).toContainText('Admin User updated this project')
  await expect(update).toContainText(renamed)
  await expect(update).toContainText('active')
  await expect(update).toContainText('draft')

  // Filter the list by the new name
  await page.goto(`/projects?q=${encodeURIComponent(renamed)}`)
  await expect(page.getByRole('link', { name: renamed })).toBeVisible()
  await expect(page.getByRole('searchbox', { name: 'Search projects' })).toHaveValue(renamed)

  // Delete
  await page.goto(detailUrl)
  await page.getByRole('button', { name: 'Delete' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Delete this project?')
  await dialog.getByRole('button', { name: 'Delete project' }).click()
  await expect(page).toHaveURL(/\/projects$/)
  await expect(page.getByText(`Deleted “${renamed}”`)).toBeVisible()
  await expect(page.getByRole('link', { name: renamed })).toHaveCount(0)
})

test('the status filter lives in the URL', async ({ authedPage: page }) => {
  await page.goto('/projects')
  await page.getByLabel('Filter by status').selectOption('archived')
  await expect(page).toHaveURL(/status=archived/)
  await expect(page.getByRole('link', { name: 'Legacy importer' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Website relaunch' })).toHaveCount(0)
})

test('a member only sees their own projects', async ({ loginAs }) => {
  const page = await loginAs('member')
  await page.goto('/projects')
  await expect(page.getByRole('link', { name: 'Onboarding checklist' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Website relaunch' })).toHaveCount(0)
})
