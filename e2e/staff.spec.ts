import { test, expect, uid, SEEDED_AGENCY } from './fixtures'

test('non-staff are sent away from /staff', async ({ loginAs }) => {
  const page = await loginAs('admin')
  await page.goto('/staff/invites')
  // requireStaff → `/` → /agencies → their one agency.
  await expect(page).toHaveURL(new RegExp(`/a/${SEEDED_AGENCY.slug}$`))
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Staff' })).toHaveCount(0)
})

test('staff create an invite; the invitee signs up, names their agency and lands in it', async ({ loginAs, browser }) => {
  const staff = await loginAs('staff')
  await staff.goto('/staff/invites')
  await expect(staff.getByRole('heading', { level: 1, name: 'Invites' })).toBeVisible()

  await staff.getByRole('button', { name: 'New invite' }).first().click()
  const dialog = staff.getByRole('dialog')
  // A staff invite founds a new agency: no role to pick.
  await expect(dialog.getByLabel('Role')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Create invite' }).click()
  await expect(dialog.getByRole('heading', { name: 'Invite created' })).toBeVisible()
  const url = await dialog.getByLabel('Invite link').inputValue()
  expect(url).toMatch(/\/invites\/[\w-]+$/)
  await dialog.getByRole('button', { name: 'Done' }).click()

  // Logged out, in a fresh browser context.
  const ctx = await browser.newContext()
  const guest = await ctx.newPage()
  await guest.goto(url)
  await expect(guest.getByRole('heading', { level: 1, name: 'Create your agency' })).toBeVisible()
  const id = uid()
  await guest.getByLabel('Agency name').fill(`Studio ${id}`)
  await guest.getByLabel('Your name').fill(`Invitee ${id}`)
  await guest.getByLabel('Email').fill(`invitee-${id}@example.com`)
  await guest.getByLabel('Password', { exact: true }).fill('passwordpassword')
  await guest.getByLabel('Confirm password').fill('passwordpassword')
  await guest.getByRole('button', { name: 'Create account' }).click()

  await expect(guest).toHaveURL(new RegExp(`/a/studio-${id}$`))
  await expect(guest.getByRole('button', { name: `Account menu for Invitee ${id}` })).toBeVisible()
  await expect(guest.getByRole('navigation', { name: 'Where you are' }).getByRole('button', { name: `Agency: Studio ${id}. Switch agency` })).toBeVisible()
  await expect(guest.getByText('No clients yet')).toBeVisible()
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
  await staff.goto('/staff/users?q=staff%40mossolabs.example')
  const row = staff.getByRole('row').filter({ hasText: 'staff@mossolabs.example' })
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
  for (const label of ['Users', 'Pending invites', 'Agencies']) {
    await expect(staff.getByRole('main').getByText(label, { exact: true }).first()).toBeVisible()
  }
})

test('staff list agencies with their owners, and the search lives in the URL', async ({ loginAs }) => {
  const staff = await loginAs('staff')
  await staff.goto('/staff/agencies')
  await expect(staff.getByRole('heading', { level: 1, name: 'Agencies' })).toBeVisible()
  await staff.getByRole('searchbox', { name: 'Search agencies' }).fill('northwind')
  await expect(staff).toHaveURL(/q=northwind/)
  const row = staff.getByRole('row').filter({ hasText: SEEDED_AGENCY.name })
  await expect(row).toContainText('owner@mossolabs.example')
  await expect(staff.getByRole('row')).toHaveCount(2) // header + Northwind
})

test('staff see each user’s agencies and role', async ({ loginAs }) => {
  const staff = await loginAs('staff')
  await staff.goto('/staff/users?q=member%40mossolabs.example')
  const row = staff.getByRole('row').filter({ hasText: 'member@mossolabs.example' })
  await expect(row).toContainText(SEEDED_AGENCY.name)
  await expect(row).toContainText('Member')
})
