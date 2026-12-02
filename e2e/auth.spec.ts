import { test, expect, createUser, injectToken, uid } from './fixtures'

test('forgot password answers with the same neutral message for any email', async ({ page }) => {
  for (const email of ['member@mossolabs.example', `nobody-${uid()}@example.com`]) {
    await page.goto('/forgot-password')
    await page.getByLabel('Email').fill(email)
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible()
    await expect(page.getByText(/if an account exists/i)).toBeVisible()
  }
})

test('a reset link without a token is refused', async ({ page }) => {
  await page.goto('/reset-password?email=member%40mossolabs.example')
  await expect(page.getByRole('heading', { level: 1, name: /invalid or has expired/i })).toBeVisible()
})

test('settings: update the profile name', async ({ page }) => {
  const user = await createUser()
  await injectToken(page, user.token)
  await page.goto('/settings')
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()

  const profile = page.getByRole('form', { name: 'Profile' })
  await expect(profile.getByLabel('Name')).toHaveValue(user.name)
  const newName = `Renamed ${uid()}`
  await profile.getByLabel('Name').fill(newName)
  await profile.getByRole('button', { name: 'Save profile' }).click()

  await expect(page.getByText('Profile saved')).toBeVisible()
  await expect(page.getByRole('button', { name: `Account menu for ${newName}` })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('form', { name: 'Profile' }).getByLabel('Name')).toHaveValue(newName)
})

test('settings: a wrong current password is shown on its field', async ({ page }) => {
  const user = await createUser()
  await injectToken(page, user.token)
  await page.goto('/settings')
  const form = page.getByRole('form', { name: 'Change password' })
  await form.getByLabel('Current password').fill('definitely-wrong')
  await form.getByLabel('New password', { exact: true }).fill('anotherpassword')
  await form.getByLabel('Confirm new password').fill('anotherpassword')
  await form.getByRole('button', { name: 'Change password' }).click()
  await expect(form.getByLabel('Current password')).toHaveAttribute('aria-invalid', 'true')
})
