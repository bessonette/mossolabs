import { test, expect, SEEDED_AGENCY } from './fixtures'
import type { Locator, Page } from '@playwright/test'

// The navigation: the sidebar shows one level at a time (the agency's pages, or one client's
// sections), and the top bar's switcher ("Where you are") moves between agencies and clients.
// These tests only read the seeded Northwind Studio.

const base = `/a/${SEEDED_AGENCY.slug}`
const agencyNav = (page: Page) => page.getByRole('navigation', { name: 'Agency' })
const clientNav = (page: Page) => page.getByRole('navigation', { name: 'Client' })
const switcher = (page: Page) => page.getByRole('navigation', { name: 'Where you are' })
const link = (nav: Locator, name: string) => nav.getByRole('link', { name, exact: true })

test('at the agency, the sidebar shows its pages and Clients is current', async ({ loginAs }) => {
  const page = await loginAs('owner')
  await page.goto(base)
  await expect(page.getByRole('heading', { level: 1, name: 'Clients' })).toBeVisible()

  const nav = agencyNav(page)
  for (const name of ['Clients', 'Projects', 'Tasks', 'Members', 'Invites', 'Activity', 'Settings', 'Billing']) {
    await expect(link(nav, name)).toBeVisible()
  }
  await expect(link(nav, 'Clients')).toHaveAttribute('aria-current', 'page')
  await expect(link(nav, 'Projects')).not.toHaveAttribute('aria-current', 'page')
  await expect(clientNav(page)).toHaveCount(0)

  // Another agency page moves the mark.
  await link(nav, 'Members').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Members' })).toBeVisible()
  await expect(link(nav, 'Members')).toHaveAttribute('aria-current', 'page')
  await expect(link(nav, 'Clients')).not.toHaveAttribute('aria-current', 'page')
})

test('opening a client lands on its projects, with its sections in groups', async ({ authedPage: page }) => {
  await page.goto(base)
  await page.getByRole('main').getByRole('link', { name: 'Aurora Coffee' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Aurora Coffee' })).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`${base}/w/aurora-coffee/projects$`))

  await expect(agencyNav(page)).toHaveCount(0)
  const nav = clientNav(page)
  const groups = {
    Client: ['Projects', 'Tasks', 'Knowledge'],
    Email: ['Emails', 'Blocks', 'Images'],
    Web: ['Pop-ups', 'Sign-ups'],
    Shared: ['Styles', 'Countdowns', 'Goals', 'Fonts'],
  }
  for (const [group, names] of Object.entries(groups)) {
    await expect(nav.getByRole('group', { name: group }).getByRole('link')).toHaveText(names)
  }
  await expect(link(nav, 'All clients')).toBeVisible()
  await expect(link(nav, 'Settings')).toBeVisible()
  await expect(link(nav, 'Projects')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { level: 2, name: 'Projects' })).toBeVisible()

  // Another section moves the mark.
  await link(nav, 'Emails').click()
  await expect(page.getByRole('heading', { level: 2, name: 'Emails' })).toBeVisible()
  await expect(link(nav, 'Emails')).toHaveAttribute('aria-current', 'page')
  await expect(link(nav, 'Projects')).not.toHaveAttribute('aria-current', 'page')

  // A project's own page (outside the client layout) still counts as Projects.
  await link(nav, 'Projects').click()
  await expect(link(nav, 'Projects')).toHaveAttribute('aria-current', 'page')
  await page.getByRole('main').getByRole('link', { name: 'Winter roast launch' }).click()
  await expect(page).toHaveURL(new RegExp(`${base}/w/aurora-coffee/projects/\\d+$`))
  await expect(page.getByRole('heading', { level: 1, name: /Winter roast launch/ })).toBeVisible()
  await expect(link(nav, 'Projects')).toHaveAttribute('aria-current', 'page')
  await expect(link(nav, 'Emails')).not.toHaveAttribute('aria-current', 'page')
})

test('the top-bar switcher moves to another client, and All clients returns to the agency', async ({ authedPage: page }) => {
  await page.goto(`${base}/w/aurora-coffee/blocks`)
  await expect(page.getByRole('heading', { level: 1, name: 'Aurora Coffee' })).toBeVisible()

  const top = switcher(page)
  await expect(top.getByRole('button', { name: `Agency: ${SEEDED_AGENCY.name}. Switch agency` })).toBeVisible()
  await top.getByRole('button', { name: 'Client: Aurora Coffee. Switch client' }).click()
  const menu = page.getByRole('menu')
  for (const name of SEEDED_AGENCY.workspaces) await expect(menu.getByRole('menuitem', { name })).toBeVisible()
  await menu.getByRole('menuitem', { name: 'Fjord Outdoor' }).click()

  await expect(page).toHaveURL(new RegExp(`${base}/w/fjord-outdoor/projects$`))
  await expect(page.getByRole('heading', { level: 1, name: 'Fjord Outdoor' })).toBeVisible()
  await expect(link(clientNav(page), 'Projects')).toHaveAttribute('aria-current', 'page')

  // Back to the agency from the switcher…
  await top.getByRole('button', { name: 'Client: Fjord Outdoor. Switch client' }).click()
  await page.getByRole('menu').getByRole('menuitem', { name: 'All clients' }).click()
  await expect(page).toHaveURL(new RegExp(`${base}$`))
  await expect(page.getByRole('heading', { level: 1, name: 'Clients' })).toBeVisible()
  await expect(top.getByRole('button', { name: 'Choose a client' })).toBeVisible()

  // …and from the sidebar.
  await page.goto(`${base}/w/lumen-bank/styles`)
  await expect(page.getByRole('heading', { level: 1, name: 'Lumen Bank' })).toBeVisible()
  await link(clientNav(page), 'All clients').click()
  await expect(page).toHaveURL(new RegExp(`${base}$`))
  await expect(link(agencyNav(page), 'Clients')).toHaveAttribute('aria-current', 'page')
})

test('a member sees no Invites, Activity, Settings or Billing, and no client Settings', async ({ loginAs }) => {
  const page = await loginAs('member')
  await page.goto(base)
  await expect(page.getByRole('heading', { level: 1, name: 'Clients' })).toBeVisible()

  const nav = agencyNav(page)
  for (const name of ['Clients', 'Projects', 'Members']) await expect(link(nav, name)).toBeVisible()
  for (const name of ['Invites', 'Activity', 'Settings', 'Billing']) await expect(link(nav, name)).toHaveCount(0)

  await page.getByRole('main').getByRole('link', { name: SEEDED_AGENCY.memberWorkspace }).click()
  await expect(page.getByRole('heading', { level: 1, name: SEEDED_AGENCY.memberWorkspace })).toBeVisible()
  const inClient = clientNav(page)
  for (const name of ['All clients', 'Projects', 'Tasks', 'Knowledge', 'Emails', 'Blocks', 'Images', 'Pop-ups', 'Styles']) await expect(link(inClient, name)).toBeVisible()
  await expect(link(inClient, 'Settings')).toHaveCount(0)

  // The switcher offers only the client they are assigned to.
  await switcher(page).getByRole('button', { name: `Client: ${SEEDED_AGENCY.memberWorkspace}. Switch client` }).click()
  const menu = page.getByRole('menu')
  await expect(menu.getByRole('menuitem', { name: SEEDED_AGENCY.memberWorkspace })).toBeVisible()
  for (const other of SEEDED_AGENCY.workspaces.filter((w) => w !== SEEDED_AGENCY.memberWorkspace)) {
    await expect(menu.getByRole('menuitem', { name: other })).toHaveCount(0)
  }
})
