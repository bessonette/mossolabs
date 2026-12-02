import { request as pwRequest } from '@playwright/test'
import { API_URL } from '../playwright.config'
import { test, expect, createUser, injectToken, uid } from './fixtures'

const API_ORIGIN = API_URL.replace(/\/api$/, '')
const MCP_URL = `${API_ORIGIN}/mcp`
const TOOLS_LIST = { jsonrpc: '2.0', id: 1, method: 'tools/list' }

test('create an API token, use it on the MCP server only, revoke it', async ({ page }) => {
  const user = await createUser()
  await injectToken(page, user.token)
  await page.goto('/settings')

  const section = page.locator('[data-slot="card"]').filter({ has: page.getByText('API tokens', { exact: true }) })
  await expect(section.getByText('No tokens yet.')).toBeVisible()

  const name = `Claude Code ${uid()}`
  await section.getByLabel('Token name').fill(name)
  // Their one agency is preselected; 90 days is the default.
  await expect(section.getByLabel('Agency')).toHaveValue(user.agency.slug)
  await expect(section.getByLabel('Expires after')).toHaveValue('90')
  await section.getByRole('button', { name: 'Create token' }).click()

  const created = section.getByRole('region', { name: `Token created: ${name}` })
  await expect(created).toBeVisible()
  await expect(created.getByText('It will not be shown again.', { exact: false })).toBeVisible()
  const secret = await created.getByLabel('Token', { exact: true }).inputValue()
  expect(secret).toMatch(/^\d+\|\w+$/)
  await expect(created.getByLabel('Claude Code', { exact: true })).toContainText(
    `claude mcp add --transport http mosso-labs ${MCP_URL} --header "Authorization: Bearer ${secret}"`,
  )
  await expect(created.getByLabel('Other agents', { exact: true })).toContainText(`"url": "${MCP_URL}"`)

  const ctx = await pwRequest.newContext()
  const bearer = { Authorization: `Bearer ${secret}`, Accept: 'application/json, text/event-stream' }

  // The secret works on the MCP server…
  const mcp = await ctx.post(MCP_URL, { headers: bearer, data: TOOLS_LIST })
  expect(mcp.status(), await mcp.text()).toBe(200)
  const tools = ((await mcp.json()).result.tools as { name: string }[]).map((t) => t.name)
  expect(tools).toContain('save-template')
  // …and nowhere in the app's API.
  const app = await ctx.get(`${API_URL}/user`, { headers: { ...bearer, Accept: 'application/json' } })
  expect(app.status()).toBe(403)

  // Done forgets the secret; the token is listed without it.
  await created.getByRole('button', { name: 'Done' }).click()
  await expect(created).toHaveCount(0)
  await expect(page.getByText(secret)).toHaveCount(0)
  const row = section.getByRole('row').filter({ hasText: name })
  await expect(row).toContainText(user.agency.name)

  // Revoke it: the MCP server refuses it at once.
  await row.getByRole('button', { name: `Revoke ${name}` }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Revoke token' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(section.getByRole('row').filter({ hasText: name })).toHaveCount(0)

  const after = await ctx.post(MCP_URL, { headers: bearer, data: TOOLS_LIST })
  expect(after.status()).toBe(401)
  await ctx.dispose()
})
