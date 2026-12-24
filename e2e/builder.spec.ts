import { test, expect, api, createAgencyUser, createUser, injectToken, uid } from './fixtures'

// The email builder: templates, blocks and styles of a workspace, assembled and compiled in the
// browser. Every test works in a fresh agency (createUser()); the seeded workspaces are only read.

async function workspaceOf(owner: Awaited<ReturnType<typeof createUser>>) {
  const ws = await api(owner.token, 'POST', `/agencies/${owner.agency.slug}/workspaces`, { name: `Builder ${uid()}` })
  const base = `/agencies/${owner.agency.slug}/workspaces/${ws.slug}`
  return { ws, base, url: `/a/${owner.agency.slug}/w/${ws.slug}` }
}

const preview = (page: import('@playwright/test').Page) => page.frameLocator('iframe[title="Email preview"]')

test('create an email and see it rendered in a sandboxed preview', async ({ page }) => {
  const owner = await createUser()
  const { url } = await workspaceOf(owner)
  await injectToken(page, owner.token)

  await page.goto(`${url}/emails`)
  await expect(page.getByText('No emails yet')).toBeVisible()
  await page.getByRole('button', { name: 'New email' }).click()
  await page.getByRole('dialog').getByLabel('Email name').fill('Launch')
  await page.getByRole('dialog').getByRole('button', { name: 'Create email' }).click()

  await expect(page).toHaveURL(new RegExp(`${url}/t/\\d+$`))
  await expect(preview(page).getByText('A headline')).toBeVisible()
  // The email's HTML is untrusted: no scripts, no same-origin access.
  await expect(page.locator('iframe[title="Email preview"]')).toHaveAttribute('sandbox', '')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()

  // Rename: unsaved until Ctrl+S; leaving first asks.
  await page.getByLabel('Email name').fill('Launch email')
  await expect(page.getByText('Unsaved changes')).toBeVisible()
  await page.getByRole('link', { name: 'Emails', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Leave without saving?')
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await page.keyboard.press('ControlOrMeta+s')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()

  await page.getByRole('link', { name: 'Emails', exact: true }).click()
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
  await expect(issues).toContainText('Block "missing" does not exist for this client.')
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

test('a member not assigned to a client cannot open its emails', async ({ browser }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  const template = await api(owner.token, 'POST', `${base}/templates`, { name: 'Private' })
  const member = await createAgencyUser(owner.agency.slug, owner.token, 'member')

  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  await injectToken(page, member.token)
  await page.goto(url)
  await expect(page.getByRole('heading', { level: 1, name: 'Client not found' })).toBeVisible()
  await page.goto(`${url}/t/${template.id}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Email not found' })).toBeVisible()
  await expect(page.getByText('Private')).toHaveCount(0)
  await ctx.close()
})

test('a variable set on the email reaches its blocks; an unset one is a warning that names the block', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  await api(owner.token, 'POST', `${base}/blocks`, {
    name: 'CTA',
    slug: 'cta',
    mjml: '<mj-section><mj-column><mj-button href="var(--cta-url)">var(--cta-label, Shop now)</mj-button></mj-column></mj-section>',
  })
  const template = await api(owner.token, 'POST', `${base}/templates`, {
    name: 'Offer',
    mjml: '<mjml>\n  <mj-body>\n    <mj-section><mj-column><mj-text><a href="var(--cta-url)">Read the story</a></mj-text></mj-column></mj-section>\n    <mj-include path="cta" />\n  </mj-body>\n</mjml>\n',
  })
  await injectToken(page, owner.token)
  await page.goto(`${url}/t/${template.id}`)

  // Nothing sets cta-url: the email's own use is one warning (its label has a fallback, so it is none).
  const issues = page.getByRole('region', { name: 'Issues' })
  await expect(issues).toContainText("var(--cta-url) is not set by the email's variables, the brand style or the overlay.")
  await expect(preview(page).getByRole('link', { name: 'Shop now' })).toHaveAttribute('href', 'var(--cta-url)')

  // Details says so, and offers to set it.
  await page.getByRole('button', { name: /Details/ }).click()
  await expect(page.getByRole('button', { name: /Details/ })).toContainText('1 variable to set')
  const toSet = page.getByRole('list', { name: 'Variables to set' })
  await expect(toSet).toContainText('Used once in this email and by 1 block cta')
  await toSet.getByRole('button', { name: 'Set cta-url' }).click()
  await page.getByLabel('Value of cta-url').fill('https://shop.test/winter?utm=mail&id=1')

  // Set once, used by the email and by the block.
  await expect(preview(page).getByRole('link', { name: 'Shop now' })).toHaveAttribute('href', 'https://shop.test/winter?utm=mail&id=1')
  await expect(preview(page).getByRole('link', { name: 'Read the story' })).toHaveAttribute('href', 'https://shop.test/winter?utm=mail&id=1')
  await expect(issues).not.toContainText('cta-url')
  await expect(page.getByRole('button', { name: /Details/ })).not.toContainText('to set')

  await page.keyboard.press('ControlOrMeta+s')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  expect((await api(owner.token, 'GET', `${base}/templates/${template.id}`)).variables).toEqual([
    { name: 'cta-url', value: 'https://shop.test/winter?utm=mail&id=1' },
  ])

  // The block's own editor does not call it an issue: it says what the block expects from an email.
  const blocks = await api(owner.token, 'GET', `${base}/blocks`)
  await page.goto(`${url}/blocks/${blocks[0].id}`)
  await expect(page.getByText('Expects var(--cta-url) from the email that includes it')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Issues' })).not.toContainText('cta-url')
})

test('QA lists every link by address, and the exports include a body-only HTML and a text version', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  const template = await api(owner.token, 'POST', `${base}/templates`, {
    name: 'QA me',
    subject: 'Back in stock',
    variables: [{ name: 'cta-url', value: 'https://aurora.coffee/roast' }],
    mjml: '<mjml><mj-body><mj-section><mj-column><mj-text><h1>Winter roast</h1><p>Dark <a href="var(--cta-url)">chocolate</a>, or <a href="#">later</a>.</p></mj-text><mj-button href="var(--cta-url)">Order</mj-button></mj-column></mj-section></mj-body></mjml>',
  })
  await injectToken(page, owner.token)
  await page.goto(`${url}/t/${template.id}`)
  await expect(preview(page).getByRole('link', { name: 'Order' })).toBeVisible()

  await page.getByRole('group', { name: 'Preview' }).getByRole('button', { name: 'QA' }).click()
  const checks = page.getByRole('list', { name: 'Checks' })
  await expect(checks).toContainText('No assembly or MJML issues')
  await expect(checks).toContainText('1 link of 3 goes nowhere')
  await expect(checks).toContainText('No preheader')
  await expect(checks).toContainText('No unsubscribe link found')

  await page.getByRole('group', { name: 'QA section' }).getByRole('button', { name: 'Links 3' }).click()
  const links = page.getByRole('list', { name: 'Links' })
  const cta = links.locator('> li').filter({ hasText: 'https://aurora.coffee/roast' })
  await expect(cta).toContainText('×2')
  await expect(cta).toContainText('var(--cta-url)')
  await expect(cta).toContainText('chocolate')
  await expect(cta).toContainText('Order')
  await expect(links.locator('> li').filter({ hasText: 'No destination' })).toContainText('later')

  await page.getByRole('group', { name: 'QA section' }).getByRole('button', { name: 'Text version' }).click()
  await expect(page.getByLabel('Text version')).toContainText('** Winter roast')
  await expect(page.getByLabel('Text version')).toContainText('Dark chocolate (https://aurora.coffee/roast), or later.')

  const download = async (item: string) => {
    await page.getByRole('button', { name: 'Export' }).click()
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: item }).click()])
    const stream = await file.createReadStream()
    const chunks: Buffer[] = []
    for await (const chunk of stream) chunks.push(chunk as Buffer)
    return { name: file.suggestedFilename(), content: Buffer.concat(chunks).toString('utf8') }
  }
  const body = await download('Download body .html')
  expect(body.name).toBe('qa-me-body.html')
  expect(body.content).not.toMatch(/<!doctype|<html|<head|<body|<title/i)
  expect(body.content).toContain('<style')
  expect(body.content).toContain('href="https://aurora.coffee/roast"')
  const text = await download('Download .txt')
  expect(text.name).toBe('qa-me.txt')
  expect(text.content).toContain('Order (https://aurora.coffee/roast)')
})
