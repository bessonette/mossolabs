import { test as base, expect, request as pwRequest, type Page } from '@playwright/test'
import { API_URL } from '../playwright.config'

// Seeded by server/database/seeders/DatabaseSeeder.php. Every seeded user has the password
// "passwordpassword" (the login form requires >= 10 characters). owner/admin/member belong to the
// agency "Northwind Studio" (SEEDED_AGENCY); the member is assigned to the Aurora Coffee workspace only.
export const USERS = {
  staff:  { email: 'staff@mossolabs.example',  password: 'passwordpassword' }, // is_staff, no agency
  owner:  { email: 'owner@mossolabs.example',  password: 'passwordpassword' }, // owner of Northwind Studio
  admin:  { email: 'admin@mossolabs.example',  password: 'passwordpassword' }, // admin: sees every workspace
  member: { email: 'member@mossolabs.example', password: 'passwordpassword' }, // member: Aurora Coffee only
} as const
export type UserKey = keyof typeof USERS

export const SEEDED_AGENCY = {
  name: 'Northwind Studio',
  slug: 'northwind-studio',
  workspaces: ['Aurora Coffee', 'Fjord Outdoor', 'Lumen Bank'],
  memberWorkspace: 'Aurora Coffee',
} as const

/** Log in over the API and return the bearer token. */
export async function apiLogin(user: UserKey = 'admin'): Promise<string> {
  // NB: no baseURL + leading-slash path here: URL resolution would drop the
  // `/api` prefix (new URL('/login', 'http://h/api') -> 'http://h/login').
  const ctx = await pwRequest.newContext()
  const res = await ctx.post(`${API_URL}/login`, { data: USERS[user] })
  expect(res.ok(), `login as ${user} failed: ${res.status()} ${await res.text()}`).toBeTruthy()
  const body = await res.json()
  await ctx.dispose()
  return body.access_token as string
}

/** A unique-enough suffix for names and emails created by a test (tests run in parallel on one DB). */
export const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

const json = (token?: string) => ({ Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) })

/** POST an invite (staff: `/staff/invites`; an agency's: `/agencies/{slug}/invites`) and return its token. */
async function inviteToken(path: string, creatorToken: string, data: Record<string, unknown> = {}): Promise<string> {
  const ctx = await pwRequest.newContext()
  const res = await ctx.post(`${API_URL}${path}`, { data, headers: json(creatorToken) })
  expect(res.ok(), `create invite failed: ${res.status()} ${await res.text()}`).toBeTruthy()
  const token = String((await res.json()).url).split('/').pop()!
  await ctx.dispose()
  return token
}

/** POST /register with an invite; returns the new user's bearer token. */
async function register(user: { name: string; email: string; password: string }, inviteToken: string, agencyName?: string) {
  const ctx = await pwRequest.newContext()
  const res = await ctx.post(`${API_URL}/register`, {
    data: { ...user, password_confirmation: user.password, invite_token: inviteToken, agency_name: agencyName },
    headers: json(),
  })
  expect(res.ok(), `register failed: ${res.status()} ${await res.text()}`).toBeTruthy()
  const token = (await res.json()).access_token as string
  await ctx.dispose()
  return token
}

const newPerson = (prefix = 'Test User') => {
  const id = uid()
  return { id, name: `${prefix} ${id}`, email: `user-${id}@example.com`, password: 'passwordpassword' }
}

/**
 * A brand-new user who OWNS a brand-new agency, made the way the app makes them: staff creates
 * an invite over the API, then the invitee registers with it and names their agency. Use it when
 * a test changes a user or an agency, so it never disturbs the seeded ones other tests rely on.
 */
export async function createUser() {
  const { id, ...user } = newPerson()
  const agencyName = `Agency ${id}`
  const token = await register(user, await inviteToken('/staff/invites', await apiLogin('staff')), agencyName)
  const ctx = await pwRequest.newContext()
  const agencies = await (await ctx.get(`${API_URL}/agencies`, { headers: json(token) })).json()
  await ctx.dispose()
  const agency = { name: agencyName, slug: String(agencies[0].slug) }
  return { ...user, token, agency }
}

/**
 * A brand-new user who joins an existing agency through one of its invites, with `role`.
 * `creatorToken` is an owner's or admin's token in that agency.
 */
export async function createAgencyUser(agencySlug: string, creatorToken: string, role: 'admin' | 'member' = 'member') {
  const { name, email, password } = newPerson(role === 'admin' ? 'Admin' : 'Member')
  const user = { name, email, password }
  const token = await register(user, await inviteToken(`/agencies/${agencySlug}/invites`, creatorToken, { role }))
  const ctx = await pwRequest.newContext()
  const me = await (await ctx.get(`${API_URL}/user`, { headers: json(token) })).json()
  await ctx.dispose()
  return { ...user, id: Number(me.id), token }
}

/** An API call as `token` (for test setup: create a workspace, assign members…). Returns the JSON body. */
export async function api(token: string, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, data?: unknown) {
  const ctx = await pwRequest.newContext()
  const res = await ctx.fetch(`${API_URL}${path}`, { method, data, headers: json(token) })
  expect(res.ok(), `${method} ${path} failed: ${res.status()} ${await res.text()}`).toBeTruthy()
  const body = res.status() === 204 ? null : await res.json()
  await ctx.dispose()
  return body
}

/** Put a token where the SPA reads it (localStorage 'auth_token', see client/src/lib/api.ts). */
export async function injectToken(page: Page, token: string) {
  await page.addInitScript((t) => localStorage.setItem('auth_token', t), token)
}

type Fixtures = {
  /** A page already authenticated as USERS.admin. */
  authedPage: Page
  /** A new browser context + page authenticated as that user (closed after the test). */
  loginAs: (user: UserKey) => Promise<Page>
}

export const test = base.extend<Fixtures>({
  authedPage: async ({ page }, use) => {
    await injectToken(page, await apiLogin('admin'))
    await use(page)
  },
  loginAs: async ({ browser }, use) => {
    const pages: Page[] = []
    await use(async (user) => {
      const ctx = await browser.newContext()
      const page = await ctx.newPage()
      await injectToken(page, await apiLogin(user))
      pages.push(page)
      return page
    })
    await Promise.all(pages.map((p) => p.context().close()))
  },
})

export { expect }
