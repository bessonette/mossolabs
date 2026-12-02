import { test, expect, api, createAgencyUser, createUser, injectToken, uid } from './fixtures'

// The email builder: templates, blocks and styles of a workspace, assembled and compiled in the
// browser. Every test works in a fresh agency (createUser()); the seeded workspaces are only read.

async function workspaceOf(owner: Awaited<ReturnType<typeof createUser>>) {
  const ws = await api(owner.token, 'POST', `/agencies/${owner.agency.slug}/workspaces`, { name: `Builder ${uid()}` })
  const base = `/agencies/${owner.agency.slug}/workspaces/${ws.slug}`
  return { ws, base, url: `/a/${owner.agency.slug}/w/${ws.slug}` }
}

const preview = (page: import('@playwright/test').Page) => page.frameLocator('iframe[title="Email preview"]')

test('create a template and see it rendered in a sandboxed preview', async ({ page }) => {
  const owner = await createUser()
  const { url } = await workspaceOf(owner)
  await injectToken(page, owner.token)

  await page.goto(url)
  await expect(page.getByText('No templates yet')).toBeVisible()
  await page.getByRole('button', { name: 'New template' }).click()
  await page.getByRole('dialog').getByLabel('Template name').fill('Launch')
  await page.getByRole('dialog').getByRole('button', { name: 'Create template' }).click()

  await expect(page).toHaveURL(new RegExp(`${url}/t/\\d+$`))
  await expect(preview(page).getByText('A headline')).toBeVisible()
  // The email's HTML is untrusted: no scripts, no same-origin access.
  await expect(page.locator('iframe[title="Email preview"]')).toHaveAttribute('sandbox', '')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()

  // Rename: unsaved until Ctrl+S; leaving first asks.
  await page.getByLabel('Template name').fill('Launch email')
  await expect(page.getByText('Unsaved changes')).toBeVisible()
  await page.getByRole('link', { name: 'Templates' }).click()
  await expect(page.getByRole('dialog')).toContainText('Leave without saving?')
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await page.keyboard.press('ControlOrMeta+s')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()

  await page.getByRole('link', { name: 'Templates' }).click()
  await expect(page.getByRole('row').filter({ hasText: 'Launch email' })).toContainText('Brand only')
})

test('an included block shows in the preview; an unknown include is a warning', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  await api(owner.token, 'POST', `${base}/blocks`, {
    name: 'Promo',
    slug: 'promo',
    mjml: '<mj-section><mj-column><mj-text>Promo from the block</mj-text></mj-column></mj-section>',
  })
  const template = await api(owner.token, 'POST', `${base}/templates`, {
    name: 'With blocks',
    mjml: '<mjml>\n  <mj-body>\n    <mj-include path="promo" />\n    <mj-include path="missing" />\n  </mj-body>\n</mjml>\n',
  })
  await injectToken(page, owner.token)

  await page.goto(`${url}/blocks`)
  await expect(page.getByRole('row').filter({ hasText: 'Promo' })).toContainText('<mj-include path="promo" />')

  await page.goto(`${url}/t/${template.id}`)
  await expect(preview(page).getByText('Promo from the block')).toBeVisible()
  const issues = page.getByRole('region', { name: 'Issues' })
  await expect(issues).toContainText('Block "missing" does not exist in this workspace.')
  await expect(issues).toContainText('Line 4')
})

test('a brand colour shows in a template, and an overlay overrides it', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  const template = await api(owner.token, 'POST', `${base}/templates`, {
    name: 'Coloured',
    mjml: '<mjml><mj-body><mj-section><mj-column><mj-button href="https://example.com">Buy</mj-button></mj-column></mj-section></mj-body></mjml>',
  })
  const styles = await api(owner.token, 'GET', `${base}/styles`)
  const brand = styles.find((s: { is_base: boolean }) => s.is_base)
  await api(owner.token, 'POST', `${base}/styles`, { name: 'Festive', settings: { colors: { primary: '#654321' } } })
  await injectToken(page, owner.token)

  // Change the brand's primary colour in the style editor.
  await page.goto(`${url}/styles/${brand.id}`)
  await page.getByLabel('Primary', { exact: true }).fill('#123456')
  await expect(preview(page).locator('td[bgcolor="#123456"]').first()).toBeAttached()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()

  // The template wears the brand…
  await page.goto(`${url}/t/${template.id}`)
  await expect(preview(page).locator('td[bgcolor="#123456"]').first()).toBeAttached()
  // …until it wears the overlay.
  await page.getByLabel('Overlay').selectOption({ label: 'Festive' })
  await expect(preview(page).locator('td[bgcolor="#654321"]').first()).toBeAttached()
  await expect(preview(page).locator('td[bgcolor="#123456"]')).toHaveCount(0)
})

test('a member not assigned to a workspace cannot open its templates', async ({ browser }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  const template = await api(owner.token, 'POST', `${base}/templates`, { name: 'Private' })
  const member = await createAgencyUser(owner.agency.slug, owner.token, 'member')

  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  await injectToken(page, member.token)
  await page.goto(url)
  await expect(page.getByRole('heading', { level: 1, name: 'Workspace not found' })).toBeVisible()
  await page.goto(`${url}/t/${template.id}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Template not found' })).toBeVisible()
  await expect(page.getByText('Private')).toHaveCount(0)
  await ctx.close()
})
