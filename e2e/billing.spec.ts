import { test, expect, api, apiLogin, createUser, injectToken, SEEDED_AGENCY } from './fixtures'

// Billing. Stripe is not configured in e2e, so nothing here goes to Stripe: the plan picker's
// checkout answers the server's "cannot be bought yet" 422 instead. The seeded Northwind Studio is
// comped on Agency by a seeded grant with no end, and only read here; tests that change billing use
// a fresh agency from createUser() (on its 14-day trial).
//
// Not covered here: the read-only (lapsed) and trial-ending banners. A new agency's trial lasts 14
// days and a grant can only end in the future (and then the agency falls back to its trial), so the
// suite can't reach either state without changing the server; the BillingBanner stories show them.

test('an owner sees Billing in the agency nav, and the comped plan with its usage', async ({ loginAs }) => {
  const page = await loginAs('owner')
  await page.goto(`/a/${SEEDED_AGENCY.slug}`)
  await page.getByRole('navigation', { name: 'Agency' }).getByRole('link', { name: 'Billing' }).click()

  await expect(page).toHaveURL(new RegExp(`/a/${SEEDED_AGENCY.slug}/billing$`))
  await expect(page.getByRole('heading', { level: 1, name: 'Billing' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Agency' })).toBeVisible()
  await expect(page.locator('[data-kind="billing"]')).toHaveText('Comped')
  await expect(page.getByText('Comped by Mosso Labs. There is nothing to pay.')).toBeVisible()
  await expect(page.getByRole('meter', { name: 'Workspaces' })).toHaveAttribute('aria-valuetext', /^\d+ of 25 workspaces$/)
  await expect(page.getByText('Unlimited people')).toBeVisible()
  // Comped: nothing to buy, and no Stripe customer to manage.
  await expect(page.getByRole('heading', { name: 'Choose a plan' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Manage billing' })).toHaveCount(0)
  // No banner for a comped agency.
  await expect(page.locator('[data-billing-status]')).toHaveCount(0)
})

test('an admin has no Billing tab, and its URL sends them to the workspaces', async ({ loginAs }) => {
  const page = await loginAs('admin')
  await page.goto(`/a/${SEEDED_AGENCY.slug}`)
  const nav = page.getByRole('navigation', { name: 'Agency' })
  await expect(nav.getByRole('link', { name: 'Settings' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Billing' })).toHaveCount(0)

  await page.goto(`/a/${SEEDED_AGENCY.slug}/billing`)
  await expect(page).toHaveURL(new RegExp(`/a/${SEEDED_AGENCY.slug}$`))
  await expect(page.getByRole('heading', { level: 1, name: 'Workspaces' })).toBeVisible()
})

test('a new agency is on its trial and can pick a plan, monthly or yearly', async ({ page }) => {
  const owner = await createUser()
  await injectToken(page, owner.token)
  await page.goto(`/a/${owner.agency.slug}/billing`)

  await expect(page.getByRole('heading', { level: 2, name: 'Studio' })).toBeVisible()
  await expect(page.locator('[data-kind="billing"]')).toHaveText('Trial')
  await expect(page.getByText(/^The trial ends on .+\(in 1[34] days\)/)).toBeVisible()
  await expect(page.getByRole('meter', { name: 'Workspaces' })).toHaveAttribute('aria-valuetext', '0 of 10 workspaces')
  // Fourteen days left: no banner yet.
  await expect(page.locator('[data-billing-status]')).toHaveCount(0)

  await expect(page.getByRole('heading', { name: 'Choose a plan' })).toBeVisible()
  const card = (name: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 3, name, exact: true }) })
  await expect(card('Solo')).toContainText('$19 a month')
  await expect(card('Studio')).toContainText('$59 a month')
  await expect(card('Agency')).toContainText('$149 a month')
  await expect(card('Scale')).toContainText('Contact us')
  await expect(card('Scale').getByRole('button')).toHaveCount(0)

  await page.getByRole('group', { name: 'Billing period' }).getByRole('button', { name: 'Yearly' }).click()
  await expect(card('Studio')).toContainText('$590 a year')
  await expect(card('Solo')).toContainText('$190 a year')

  // Stripe isn't configured here: the server says so, and the page shows it instead of leaving.
  await card('Studio').getByRole('button', { name: 'Choose Studio' }).click()
  await expect(page.getByRole('alert')).toContainText('This plan cannot be bought yet. Contact us.')
  await expect(page).toHaveURL(new RegExp(`/a/${owner.agency.slug}/billing$`))
})

test('staff grant an agency a plan, then revoke it', async ({ loginAs }) => {
  const owner = await createUser()
  const staff = await loginAs('staff')
  await staff.goto(`/staff/agencies?q=${encodeURIComponent(owner.agency.name)}`)
  const row = staff.getByRole('row').filter({ hasText: owner.agency.name })
  await expect(row.locator('[data-kind="billing"]')).toHaveText('Trial')
  await expect(row).toContainText('Studio')

  await row.getByRole('button', { name: `Plan and limits for ${owner.agency.name}` }).click()
  const dialog = staff.getByRole('dialog', { name: `Plan and limits: ${owner.agency.name}` })
  await expect(dialog.getByText('No grants yet')).toBeVisible()

  // The form wants a plan or a limit, and a note.
  await dialog.getByRole('button', { name: 'Grant' }).click()
  await expect(dialog.getByText('Choose a plan or raise a limit.')).toBeVisible()
  await expect(dialog.getByText('Say why. Other staff read it.')).toBeVisible()

  await dialog.getByLabel('Plan').selectOption('agency')
  await dialog.getByLabel('Note').fill('Design partner through the beta.')
  await dialog.getByRole('button', { name: 'Grant' }).click()
  const grant = dialog.getByRole('listitem').filter({ hasText: 'Design partner through the beta.' })
  await expect(grant).toContainText('Agency plan')
  await expect(grant.locator('[data-kind="grant"]')).toHaveText('Active')
  await expect(dialog.getByTestId('grants-status')).toHaveText('Comped')
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(row.locator('[data-kind="billing"]')).toHaveText('Comped')

  // The owner sees it on their billing page: comped, no plan picker.
  const ownerPage = await staff.context().browser()!.newContext().then((c) => c.newPage())
  await injectToken(ownerPage, owner.token)
  await ownerPage.goto(`/a/${owner.agency.slug}/billing`)
  await expect(ownerPage.locator('[data-kind="billing"]')).toHaveText('Comped')
  await expect(ownerPage.getByRole('heading', { name: 'Choose a plan' })).toHaveCount(0)
  await ownerPage.context().close()

  // Revoke: the agency falls back to its trial.
  await row.getByRole('button', { name: `Plan and limits for ${owner.agency.name}` }).click()
  await grant.getByRole('button', { name: 'Revoke' }).click()
  const confirm = staff.getByRole('dialog', { name: 'Revoke this grant?' })
  await confirm.getByRole('button', { name: 'Revoke grant' }).click()
  await expect(confirm).toHaveCount(0)
  await expect(grant.locator('[data-kind="grant"]')).toHaveText('Revoked')
  await expect(grant.getByRole('button', { name: 'Revoke' })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(row.locator('[data-kind="billing"]')).toHaveText('Trial')
})

test('a full plan answers 402 and the invite dialog shows why', async ({ page }) => {
  const owner = await createUser()
  // Solo allows one person: the owner.
  await api(await apiLogin('staff'), 'POST', `/staff/agencies/${owner.agency.slug}/grants`, { plan: 'solo', note: 'e2e: a full plan' })

  await injectToken(page, owner.token)
  await page.goto(`/a/${owner.agency.slug}/invites`)
  await page.getByRole('button', { name: 'New invite' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Create invite' }).click()
  await expect(dialog.getByRole('alert')).toContainText('The Solo plan allows 1 person. An owner can change the plan under Billing.')
  // The form stays as it was, ready to try again.
  await expect(dialog.getByRole('button', { name: 'Create invite' })).toBeEnabled()
})
