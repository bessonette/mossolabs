import { test, expect, api, createAgencyUser, createUser, injectToken, uid, SEEDED_AGENCY } from './fixtures'
import type { Browser } from '@playwright/test'

// Agencies are the tenant; clients (workspaces) live inside them. Tests that change an agency use a fresh
// one (createUser() = the owner of a new agency); the seeded Northwind Studio is only read.

const asToken = async (browser: Browser, token: string) => {
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  await injectToken(page, token)
  return page
}

test('an owner creates, renames and deletes a client', async ({ page }) => {
  const owner = await createUser()
  await injectToken(page, owner.token)
  const name = `Client ${uid()}`
  const renamed = `${name} (renamed)`

  // One agency: /agencies goes straight into it.
  await page.goto('/agencies')
  await expect(page).toHaveURL(new RegExp(`/a/${owner.agency.slug}$`))
  await expect(page.getByRole('heading', { level: 1, name: 'Clients' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Agency' })).toBeVisible()
  await expect(page.getByText('No clients yet')).toBeVisible()

  // Create
  await page.getByRole('link', { name: 'New client' }).click()
  await page.getByLabel('Client name').fill(name)
  await page.getByRole('button', { name: 'Create client' }).click()
  // A client opens on its projects.
  await expect(page).toHaveURL(new RegExp(`/a/${owner.agency.slug}/w/client-[a-z0-9-]+/projects$`))
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  await expect(page.getByText('No projects yet')).toBeVisible()
  const detailUrl = page.url().replace(/\/projects$/, '')

  // Rename (the client's Settings): the address stays the same.
  await page.getByRole('navigation', { name: 'Client' }).getByRole('link', { name: 'Settings' }).click()
  await page.getByLabel('Client name').fill(renamed)
  await page.getByRole('button', { name: 'Rename' }).click()
  await expect(page.getByRole('heading', { level: 1, name: renamed })).toBeVisible()
  expect(page.url()).toBe(`${detailUrl}/settings`)

  // The agency's activity names it (back to the agency first: inside a client the sidebar is the client's).
  await page.getByRole('navigation', { name: 'Client' }).getByRole('link', { name: 'All clients' }).click()
  await page.getByRole('navigation', { name: 'Agency' }).getByRole('link', { name: 'Activity' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Activity' })).toBeVisible()
  await expect(page.getByRole('main').getByText(`updated “${renamed}”`)).toBeVisible()

  // The list shows it.
  await page.getByRole('navigation', { name: 'Agency' }).getByRole('link', { name: 'Clients' }).click()
  await page.getByRole('main').getByRole('link', { name: renamed }).click()

  // Delete (the client's Settings)
  await page.getByRole('navigation', { name: 'Client' }).getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Delete this client?')
  await dialog.getByRole('button', { name: 'Delete client' }).click()
  await expect(page).toHaveURL(new RegExp(`/a/${owner.agency.slug}$`))
  await expect(page.getByText(`Deleted “${renamed}”`)).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: renamed })).toHaveCount(0)
})

test('a member sees only their assigned client and no manager controls', async ({ loginAs }) => {
  const page = await loginAs('member')
  const base = `/a/${SEEDED_AGENCY.slug}`
  await page.goto('/agencies')
  await expect(page).toHaveURL(new RegExp(`${base}$`))

  const main = page.getByRole('main')
  await expect(main.getByRole('link', { name: SEEDED_AGENCY.memberWorkspace })).toBeVisible()
  for (const other of SEEDED_AGENCY.workspaces.filter((w) => w !== SEEDED_AGENCY.memberWorkspace)) {
    await expect(main.getByRole('link', { name: other })).toHaveCount(0)
  }
  await expect(page.getByRole('link', { name: 'New client' })).toHaveCount(0)

  const nav = page.getByRole('navigation', { name: 'Agency' })
  await expect(nav.getByRole('link', { name: 'Members' })).toBeVisible()
  for (const section of ['Invites', 'Activity', 'Settings']) {
    await expect(nav.getByRole('link', { name: section })).toHaveCount(0)
  }

  // Their client: its projects and emails, but no Settings section (rename, members, delete).
  await main.getByRole('link', { name: SEEDED_AGENCY.memberWorkspace }).click()
  await expect(page.getByRole('heading', { level: 1, name: SEEDED_AGENCY.memberWorkspace })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Winter roast launch' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Client' }).getByRole('link', { name: 'Emails' }).click()
  await expect(page.getByRole('link', { name: 'Welcome' })).toBeVisible()
  const wsNav = page.getByRole('navigation', { name: 'Client' })
  await expect(wsNav.getByRole('link', { name: 'Blocks' })).toBeVisible()
  await expect(wsNav.getByRole('link', { name: 'Settings' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Rename' })).toHaveCount(0)
  await page.goto(`${base}/w/aurora-coffee/settings`)
  await expect(page).toHaveURL(new RegExp(`${base}$`))

  // Another client's URL: the API answers 404.
  await page.goto(`${base}/w/fjord-outdoor`)
  await expect(page.getByRole('heading', { level: 1, name: 'Client not found' })).toBeVisible()

  // Manager pages send them back to the clients.
  await page.goto(`${base}/settings`)
  await expect(page).toHaveURL(new RegExp(`${base}$`))

  // Members: read-only, except leaving.
  await page.goto(`${base}/members`)
  await expect(page.getByRole('heading', { level: 1, name: 'Members' })).toBeVisible()
  await expect(page.getByRole('combobox')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Leave the agency' })).toBeVisible()
})

test('a manager invites someone; they sign up with the link and land in the agency', async ({ page, browser }) => {
  const owner = await createUser()
  await injectToken(page, owner.token)
  await page.goto(`/a/${owner.agency.slug}/invites`)
  await expect(page.getByRole('heading', { level: 1, name: 'Invites' })).toBeVisible()

  await page.getByRole('button', { name: 'New invite' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Role').selectOption('admin')
  await dialog.getByRole('button', { name: 'Create invite' }).click()
  const url = await dialog.getByLabel('Invite link').inputValue()
  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('row').filter({ hasText: 'Pending' })).toContainText('Admin')

  const ctx = await browser.newContext()
  const guest = await ctx.newPage()
  await guest.goto(url)
  await expect(guest.getByRole('heading', { level: 1, name: `Join ${owner.agency.name}` })).toBeVisible()
  await expect(guest.getByLabel('Agency name')).toHaveCount(0)
  const id = uid()
  await guest.getByLabel('Your name').fill(`Invitee ${id}`)
  await guest.getByLabel('Email').fill(`invitee-${id}@example.com`)
  await guest.getByLabel('Password', { exact: true }).fill('passwordpassword')
  await guest.getByLabel('Confirm password').fill('passwordpassword')
  await guest.getByRole('button', { name: 'Create account' }).click()

  await expect(guest).toHaveURL(new RegExp(`/a/${owner.agency.slug}$`))
  await expect(guest.getByRole('heading', { level: 1, name: 'Clients' })).toBeVisible()
  // An admin: the manager sections are there.
  await expect(guest.getByRole('navigation', { name: 'Agency' }).getByRole('link', { name: 'Settings' })).toBeVisible()
  await ctx.close()

  await page.reload()
  await expect(page.getByRole('row').filter({ hasText: 'Used' })).toBeVisible()
  await page.goto(`/a/${owner.agency.slug}/members`)
  await expect(page.getByRole('row').filter({ hasText: `Invitee ${id}` })).toBeVisible()
})

test('a signed-in user accepts an invite and joins a second agency', async ({ page }) => {
  const owner = await createUser()
  const other = await createUser()
  const invite = await api(owner.token, 'POST', `/agencies/${owner.agency.slug}/invites`, { role: 'member' })

  await injectToken(page, other.token)
  await page.goto(new URL(invite.url).pathname)
  await expect(page.getByRole('heading', { level: 1, name: `Join ${owner.agency.name}` })).toBeVisible()
  await expect(page.getByText(`Signed in as ${other.email}`)).toBeVisible()
  await page.getByRole('button', { name: `Join ${owner.agency.name}` }).click()
  await expect(page).toHaveURL(new RegExp(`/a/${owner.agency.slug}$`))
  await expect(page.getByText(`You joined ${owner.agency.name}`)).toBeVisible()

  // Two agencies now: /agencies lists both instead of redirecting.
  await page.goto('/agencies')
  await expect(page.getByRole('heading', { level: 1, name: 'Your agencies' })).toBeVisible()
  await expect(page.getByRole('link', { name: new RegExp(owner.agency.name) })).toBeVisible()
  await expect(page.getByRole('link', { name: new RegExp(other.agency.name) })).toBeVisible()
})

test('a manager assigns a member to a client, and the member then sees it', async ({ page, browser }) => {
  const owner = await createUser()
  const member = await createAgencyUser(owner.agency.slug, owner.token, 'member')
  const ws = await api(owner.token, 'POST', `/agencies/${owner.agency.slug}/workspaces`, { name: `Assigned ${uid()}` })

  const asMember = await asToken(browser, member.token)
  await asMember.goto(`/a/${owner.agency.slug}`)
  await expect(asMember.getByText('No clients assigned to you')).toBeVisible()

  await injectToken(page, owner.token)
  await page.goto(`/a/${owner.agency.slug}/w/${ws.slug}/settings`)
  const form = page.getByRole('form', { name: 'Assigned members' })
  await form.getByLabel(member.name).check()
  await form.getByRole('button', { name: 'Save members' }).click()
  await expect(page.getByText('Members saved')).toBeVisible()

  await asMember.reload()
  await expect(asMember.getByRole('main').getByRole('link', { name: ws.name })).toBeVisible()
  await asMember.context().close()
})

test('members: the server’s rules show as messages (the last owner can’t step down)', async ({ page }) => {
  const owner = await createUser()
  const member = await createAgencyUser(owner.agency.slug, owner.token, 'member')
  await injectToken(page, owner.token)
  await page.goto(`/a/${owner.agency.slug}/members`)

  // Promote the member to admin.
  await page.getByLabel(`Role of ${member.name}`).selectOption('admin')
  await expect(page.getByText(`${member.name} is now admin`)).toBeVisible()

  // The only owner demotes themselves: the server's 422 comes back as a toast; the role stays.
  await page.getByLabel(`Role of ${owner.name}`).selectOption('member')
  await expect(page.getByText('An agency needs at least one owner')).toBeVisible()
  await expect(page.getByLabel(`Role of ${owner.name}`)).toHaveValue('owner')

  // Remove the (now) admin.
  await page.getByRole('button', { name: `Remove ${member.name}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove member' }).click()
  await expect(page.getByText(`Removed ${member.name}`)).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: member.email })).toHaveCount(0)
})

test('a user of one agency gets not-found for another agency’s URLs', async ({ page }) => {
  const outsider = await createUser()
  await injectToken(page, outsider.token)
  for (const path of [`/a/${SEEDED_AGENCY.slug}`, `/a/${SEEDED_AGENCY.slug}/members`, `/a/${SEEDED_AGENCY.slug}/w/aurora-coffee`]) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
    await expect(page.getByText(SEEDED_AGENCY.name)).toHaveCount(0)
  }
})
