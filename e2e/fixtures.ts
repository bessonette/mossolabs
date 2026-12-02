import { test as base, expect, request as pwRequest, type Page } from '@playwright/test'
import { API_URL } from '../playwright.config'

// Seeded by server/database/seeders (DatabaseSeeder + RolesSeeder). Every
// seeded user has the password "passwordpassword" (the login form requires
// >= 10 characters).
export const USERS = {
  staff:  { email: 'staff@acme.example',  password: 'passwordpassword' }, // is_staff, no role
  admin:  { email: 'admin@acme.example',  password: 'passwordpassword' }, // role admin: sees every project
  member: { email: 'member@acme.example', password: 'passwordpassword' }, // role member: sees own projects
} as const
export type UserKey = keyof typeof USERS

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

/**
 * A brand-new user, made the way the app makes them: staff creates an invite over the API, then
 * the invitee registers with it. Use it when a test changes the user (profile, password) so it
 * never disturbs the seeded ones other tests rely on.
 */
export async function createUser(role: 'admin' | 'member' = 'member') {
  const staffToken = await apiLogin('staff')
  const ctx = await pwRequest.newContext()
  const invite = await ctx.post(`${API_URL}/staff/invites`, {
    data: { role },
    headers: { Authorization: `Bearer ${staffToken}`, Accept: 'application/json' },
  })
  expect(invite.ok(), `create invite failed: ${invite.status()} ${await invite.text()}`).toBeTruthy()
  const token = String((await invite.json()).url).split('/').pop()!
  const id = uid()
  const user = { name: `Test User ${id}`, email: `user-${id}@example.com`, password: 'passwordpassword' }
  const reg = await ctx.post(`${API_URL}/register`, {
    data: { ...user, password_confirmation: user.password, invite_token: token },
    headers: { Accept: 'application/json' },
  })
  expect(reg.ok(), `register failed: ${reg.status()} ${await reg.text()}`).toBeTruthy()
  const accessToken = (await reg.json()).access_token as string
  await ctx.dispose()
  return { ...user, token: accessToken }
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
