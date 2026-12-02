import { test, expect, USERS } from './fixtures'

test('a guest sees the landing page with a way to log in', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: /welcome to/i })).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: 'Log in' })).toBeVisible()
  await expect(page.getByRole('banner').getByRole('link', { name: 'Log in' })).toBeVisible()
})

test('logging in through the form lands on projects, and logging out returns to /login', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill(USERS.admin.email)
  await page.getByLabel('Password', { exact: true }).fill(USERS.admin.password)
  await page.getByRole('button', { name: 'Log in' }).click()

  await expect(page).toHaveURL(/\/projects$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Website relaunch' })).toBeVisible()

  await page.getByRole('button', { name: /account menu for admin user/i }).click()
  await page.getByRole('menuitem', { name: 'Log out' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Log in' })).toBeVisible()

  // The token is gone: protected pages send us back to log in.
  await page.goto('/projects')
  await expect(page).toHaveURL(/\/login\?next=/)
})

test('wrong credentials show the server message', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill(USERS.admin.email)
  await page.getByLabel('Password', { exact: true }).fill('not-the-password')
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByRole('alert')).toContainText('credentials are incorrect')
  await expect(page).toHaveURL(/\/login/)
})

test('a protected page sends a guest to /login and back after logging in (?next=)', async ({ page }) => {
  await page.goto('/projects/new')
  await expect(page).toHaveURL(/\/login\?next=%2Fprojects%2Fnew/)
  await page.getByLabel('Email').fill(USERS.member.email)
  await page.getByLabel('Password', { exact: true }).fill(USERS.member.password)
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page).toHaveURL(/\/projects\/new$/)
  await expect(page.getByRole('heading', { level: 1, name: 'New project' })).toBeVisible()
})
