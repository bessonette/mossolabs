import { test, expect, USERS, SEEDED_AGENCY } from './fixtures'

test('a guest sees the landing page with a way to log in', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: /email, più mosso/i })).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: 'Log in' })).toBeVisible()
  await expect(page.getByRole('banner').getByRole('link', { name: 'Log in' })).toBeVisible()
})

test('logging in through the form lands in the agency, and logging out returns to /login', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill(USERS.owner.email)
  await page.getByLabel('Password', { exact: true }).fill(USERS.owner.password)
  await page.getByRole('button', { name: 'Log in' }).click()

  // One agency: /agencies goes straight into it.
  await expect(page).toHaveURL(new RegExp(`/a/${SEEDED_AGENCY.slug}$`))
  await expect(page.getByRole('heading', { level: 1, name: 'Clients' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Where you are' }).getByRole('button', { name: `Agency: ${SEEDED_AGENCY.name}. Switch agency` })).toBeVisible()
  for (const ws of SEEDED_AGENCY.workspaces) await expect(page.getByRole('link', { name: ws })).toBeVisible()

  await page.getByRole('button', { name: /account menu for owner user/i }).click()
  await page.getByRole('menuitem', { name: 'Log out' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Log in' })).toBeVisible()

  // The token is gone: protected pages send us back to log in.
  await page.goto('/agencies')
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
  const path = `/a/${SEEDED_AGENCY.slug}/members`
  await page.goto(path)
  await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path)}`))
  await page.getByLabel('Email').fill(USERS.member.email)
  await page.getByLabel('Password', { exact: true }).fill(USERS.member.password)
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  await expect(page.getByRole('heading', { level: 1, name: 'Members' })).toBeVisible()
})

test('someone in no agency is told how to join one', async ({ loginAs }) => {
  const page = await loginAs('staff')
  await page.goto('/agencies')
  await expect(page.getByRole('heading', { level: 1, name: 'Your agencies' })).toBeVisible()
  await expect(page.getByText("You're not in an agency yet")).toBeVisible()
})
