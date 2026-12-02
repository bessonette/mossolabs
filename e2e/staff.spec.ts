import { test, expect, uid } from './fixtures'

test('non-staff are sent away from /staff', async ({ loginAs }) => {
  const page = await loginAs('admin')
  await page.goto('/staff/invites')
  // requireStaff → `/`, which sends a signed-in user on to /projects.
  await expect(page).toHaveURL(/\/projects$/)
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Staff' })).toHaveCount(0)
})

test('staff create an invite; the invitee signs up with the link and lands logged in', async ({ loginAs, browser }) => {
  const staff = await loginAs('staff')
  await staff.goto('/staff/invites')
  await expect(staff.getByRole('heading', { level: 1, name: 'Invites' })).toBeVisible()

  await staff.getByRole('button', { name: 'New invite' }).first().click()
  const dialog = staff.getByRole('dialog')
  await dialog.getByLabel('Role').selectOption('member')
  await dialog.getByRole('button', { name: 'Create invite' }).click()
  await expect(dialog.getByRole('heading', { name: 'Invite created' })).toBeVisible()
  const url = await dialog.getByLabel('Invite link').inputValue()
  expect(url).toMatch(/\/invites\/[\w-]+$/)
  await dialog.getByRole('button', { name: 'Done' }).click()

  // Logged out, in a fresh browser context.
  const ctx = await browser.newContext()
  const guest = await ctx.newPage()
  await guest.goto(url)
  await expect(guest.getByRole('heading', { level: 1, name: 'Create your account' })).toBeVisible()
  const id = uid()
  await guest.getByLabel('Name').fill(`Invitee ${id}`)
  await guest.getByLabel('Email').fill(`invitee-${id}@example.com`)
  await guest.getByLabel('Password', { exact: true }).fill('passwordpassword')
  await guest.getByLabel('Confirm password').fill('passwordpassword')
  await guest.getByRole('button', { name: 'Create account' }).click()

  await expect(guest).toHaveURL(/\/projects$/)
  await expect(guest.getByRole('button', { name: `Account menu for Invitee ${id}` })).toBeVisible()
  await expect(guest.getByText('No projects yet')).toBeVisible()
  await ctx.close()

  // The single-use invite now reads "Used" for staff.
  await staff.reload()
  await expect(staff.getByRole('row').filter({ hasText: 'Used' }).first()).toBeVisible()
})

test('staff revoke an invite and its link stops working', async ({ loginAs, browser }) => {
  const staff = await loginAs('staff')
  const email = `revoke-${uid()}@example.com`
  await staff.goto('/staff/invites')
  await staff.getByRole('button', { name: 'New invite' }).first().click()
  const dialog = staff.getByRole('dialog')
  await dialog.getByLabel('Email (optional)').fill(email)
  await dialog.getByRole('button', { name: 'Create invite' }).click()
  const url = await dialog.getByLabel('Invite link').inputValue()
  await dialog.getByRole('button', { name: 'Done' }).click()

  const row = staff.getByRole('row').filter({ hasText: email })
  await expect(row).toContainText('Pending')
  await row.getByRole('button', { name: 'Revoke' }).click()
  await staff.getByRole('dialog').getByRole('button', { name: 'Revoke invite' }).click()
  await expect(row).toContainText('Revoked')
  await expect(row.getByRole('button', { name: 'Revoke' })).toHaveCount(0)

  const ctx = await browser.newContext()
  const guest = await ctx.newPage()
  await guest.goto(url)
  await expect(guest.getByRole('heading', { level: 1, name: 'This invite is no longer valid' })).toBeVisible()
  await ctx.close()
})

test('staff can’t remove their own staff access: the server’s 422 shows in the dialog', async ({ loginAs }) => {
  const staff = await loginAs('staff')
  await staff.goto('/staff/users?q=staff%40acme.example')
  const row = staff.getByRole('row').filter({ hasText: 'staff@acme.example' })
  await row.getByRole('button', { name: /remove staff/i }).click()
  const dialog = staff.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Remove staff' }).click()
  await expect(dialog.getByRole('alert')).toContainText("can't remove your own staff access")
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(row).toContainText('Staff')
})

test('the staff overview shows the counts', async ({ loginAs }) => {
  const staff = await loginAs('staff')
  await staff.goto('/staff')
  await expect(staff.getByRole('heading', { level: 1, name: 'Staff' })).toBeVisible()
  for (const label of ['Users', 'Pending invites', 'Projects']) {
    await expect(staff.getByRole('main').getByText(label, { exact: true }).first()).toBeVisible()
  }
})
