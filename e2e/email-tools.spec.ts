import { test, expect, api, createUser, injectToken, uid } from './fixtures'
import type { Page } from '@playwright/test'

// What an email gets beyond its MJML: block parameters, campaign tracking, sample data for the
// ESP's tags, the dark and images-off previews, and QA's link check and copy checks.
// Every test works in a fresh agency (createUser()).

async function workspaceOf(owner: Awaited<ReturnType<typeof createUser>>) {
  const ws = await api(owner.token, 'POST', `/agencies/${owner.agency.slug}/workspaces`, { name: `Tools ${uid()}` })
  const base = `/agencies/${owner.agency.slug}/workspaces/${ws.slug}`
  return { base, url: `/a/${owner.agency.slug}/w/${ws.slug}` }
}

const preview = (page: Page) => page.frameLocator('iframe[title="Email preview"]')
const CTA = '<mj-section><mj-column><mj-button href="var(--cta-url)">var(--cta-label, Shop now)</mj-button></mj-column></mj-section>'

test('one block, used twice with its own values; the Build panel sets them on the include', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  await api(owner.token, 'POST', `${base}/blocks`, { name: 'CTA', slug: 'cta', mjml: CTA })
  const template = await api(owner.token, 'POST', `${base}/templates`, {
    name: 'Two buttons',
    mjml: '<mjml>\n  <mj-body>\n    <mj-include path="cta" cta-url="https://a.test/first" cta-label="First" />\n    <mj-include path="cta" />\n  </mj-body>\n</mjml>',
  })
  await injectToken(page, owner.token)
  await page.goto(`${url}/t/${template.id}`)

  await expect(preview(page).getByRole('link', { name: 'First' })).toHaveAttribute('href', 'https://a.test/first')
  // The second use gets no value: the warning is about that include, on its line.
  const issues = page.getByRole('region', { name: 'Issues' })
  await expect(issues).toContainText('Block "cta" uses var(--cta-url), which is not set.')
  await expect(issues).toContainText('Line 4')

  await page.getByRole('group', { name: 'Editor view' }).getByRole('button', { name: 'Build' }).click()
  await page.getByRole('tree', { name: 'Outline' }).getByRole('treeitem').nth(1).click()
  const props = page.getByRole('region', { name: 'Properties' })
  await expect(props.getByRole('heading', { name: 'Parameters' })).toBeVisible()
  await props.getByLabel('cta-url', { exact: true }).fill('https://a.test/second')
  await props.getByLabel('cta-label', { exact: true }).fill('Second')

  await expect(preview(page).getByRole('link', { name: 'Second' })).toHaveAttribute('href', 'https://a.test/second')
  await expect(issues).not.toContainText('cta-url')
  await page.keyboard.press('ControlOrMeta+s')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  expect((await api(owner.token, 'GET', `${base}/templates/${template.id}`)).mjml).toContain(
    '<mj-include path="cta" cta-url="https://a.test/second" cta-label="Second" />',
  )
})

test('campaign tracking lands on every link, in the preview and in QA', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  const template = await api(owner.token, 'POST', `${base}/templates`, {
    name: 'Tracked',
    variables: [{ name: 'cta-url', value: 'https://a.test/roast?size=250' }],
    mjml: '<mjml><mj-body><mj-section><mj-column><mj-text><a href="mailto:hi@a.test">Write</a> or <a href="https://a.test/?utm_source=own">keep</a></mj-text><mj-button href="var(--cta-url)">Order</mj-button></mj-column></mj-section></mj-body></mjml>',
  })
  await injectToken(page, owner.token)
  await page.goto(`${url}/t/${template.id}`)

  await page.getByRole('button', { name: /Details/ }).click()
  await page.getByLabel('Source', { exact: true }).fill('newsletter')
  await page.getByLabel('Campaign', { exact: true }).fill('winter roast')
  await expect(page.getByText('?utm_source=newsletter&utm_campaign=winter%20roast')).toBeVisible()

  await expect(preview(page).getByRole('link', { name: 'Order' })).toHaveAttribute('href', 'https://a.test/roast?size=250&utm_source=newsletter&utm_campaign=winter%20roast')
  // A link's own parameter is kept; what is not a web link is left alone.
  await expect(preview(page).getByRole('link', { name: 'keep' })).toHaveAttribute('href', 'https://a.test/?utm_source=own&utm_campaign=winter%20roast')
  await expect(preview(page).getByRole('link', { name: 'Write' })).toHaveAttribute('href', 'mailto:hi@a.test')

  await page.keyboard.press('ControlOrMeta+s')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  expect((await api(owner.token, 'GET', `${base}/templates/${template.id}`)).utm).toEqual({ source: 'newsletter', campaign: 'winter roast' })

  // QA reads the email as exported: the tagged address, still traced to its variable.
  await page.getByRole('group', { name: 'Preview' }).getByRole('button', { name: 'QA' }).click()
  await page.getByRole('group', { name: 'QA section' }).getByRole('button', { name: /^Links/ }).click()
  const order = page.getByRole('list', { name: 'Links' }).locator('> li').filter({ hasText: 'size=250' })
  await expect(order).toContainText('https://a.test/roast?size=250&utm_source=newsletter&utm_campaign=winter%20roast')
  await expect(order).toContainText('var(--cta-url)')
})

test('sample data stands in for the ESP’s tags in the preview only', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  const mjml = '<mjml><mj-body><mj-section><mj-column><mj-text>Hi {{ first_name }}, welcome.</mj-text></mj-column></mj-section></mj-body></mjml>'
  const template = await api(owner.token, 'POST', `${base}/templates`, { name: 'Personal', mjml })
  await injectToken(page, owner.token)
  await page.goto(`${url}/t/${template.id}`)
  await expect(preview(page).getByText('Hi {{ first_name }}, welcome.')).toBeVisible()

  // The tag found in the email is offered; one click and a value.
  await page.getByRole('button', { name: 'Edit sample data' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '{{ first_name }}' }).click()
  await dialog.getByLabel('Sample for {{ first_name }}').fill('Ada <b>')
  await dialog.getByRole('button', { name: 'Save sample data' }).click()
  await expect(dialog).toBeHidden()

  // Shown as text, never as markup; the switch brings the tag back.
  await expect(preview(page).getByText('Hi Ada <b>, welcome.')).toBeVisible()
  const toggle = page.getByRole('button', { name: 'Sample data', exact: true })
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await toggle.click()
  await expect(preview(page).getByText('Hi {{ first_name }}, welcome.')).toBeVisible()
  await toggle.click()

  // It belongs to the workspace, and the email keeps its tag: saved and in the text version.
  const ws = await api(owner.token, 'GET', base)
  expect(ws.preview_data).toEqual([{ tag: '{{ first_name }}', value: 'Ada <b>' }])
  expect((await api(owner.token, 'GET', `${base}/templates/${template.id}`)).mjml).toBe(mjml)
  await page.getByRole('group', { name: 'Preview' }).getByRole('button', { name: 'QA' }).click()
  await page.getByRole('group', { name: 'QA section' }).getByRole('button', { name: 'Text version' }).click()
  await expect(page.getByLabel('Text version')).toContainText('Hi {{ first_name }}, welcome.')
})

test('the preview shows the email in dark mode and with images off', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  const body = '<mj-body><mj-section><mj-column><mj-image src="https://img.test/hero.jpg" alt="A bag of beans" /><mj-text css-class="copy">Hello</mj-text></mj-column></mj-section></mj-body>'
  const plain = await api(owner.token, 'POST', `${base}/templates`, { name: 'Plain', mjml: `<mjml>${body}</mjml>` })
  const dark = await api(owner.token, 'POST', `${base}/templates`, {
    name: 'Dark aware',
    mjml: `<mjml><mj-head><mj-style>@media (prefers-color-scheme: dark) { .copy div { color: rgb(1, 2, 3) !important; } }</mj-style></mj-head>${body}</mjml>`,
  })
  await injectToken(page, owner.token)
  const frame = page.locator('iframe[title="Email preview"]')
  const as = page.getByRole('group', { name: 'Preview as' })

  await page.goto(`${url}/t/${plain.id}`)
  await expect(preview(page).getByText('Hello')).toBeVisible()
  await as.getByRole('button', { name: 'Images off' }).click()
  await expect(page.getByText('Images off: what a reader sees before allowing images.')).toBeVisible()
  await expect(frame).toHaveAttribute('srcdoc', /^<meta http-equiv="Content-Security-Policy" content="[^"]*img-src 'none';/)
  // Still an empty sandbox, whatever the preview is asked to show.
  await expect(frame).toHaveAttribute('sandbox', '')
  // The image is refused, so nothing of it is drawn: only its alt text stands in.
  await expect.poll(() => preview(page).getByRole('img', { name: 'A bag of beans' }).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(0)

  // No dark styles of its own: an inversion, and it says it is an approximation.
  await as.getByRole('button', { name: 'Dark mode' }).click()
  await expect(page.getByText('Dark mode, approximated')).toBeVisible()
  await expect(preview(page).locator('html')).toHaveCSS('filter', 'invert(1) hue-rotate(180deg)')
  // The alt text is all that is left of the image: it keeps the inverted colours, so it stays readable.
  await expect(preview(page).getByRole('img', { name: 'A bag of beans' })).toHaveCSS('filter', 'none')

  // With its own dark styles: those apply, nothing is inverted.
  await page.goto(`${url}/t/${dark.id}`)
  await expect(preview(page).getByText('Hello')).not.toHaveCSS('color', 'rgb(1, 2, 3)')
  await as.getByRole('button', { name: 'Dark mode' }).click()
  await expect(page.getByText('Dark mode: the email’s own dark styles.')).toBeVisible()
  await expect(preview(page).getByText('Hello')).toHaveCSS('color', 'rgb(1, 2, 3)')
  await expect(preview(page).locator('html')).toHaveCSS('filter', 'none')
})

test('QA checks links through the server, flags unfinished copy and checks spelling', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  const template = await api(owner.token, 'POST', `${base}/templates`, {
    name: 'Rough draft',
    mjml: '<mjml><mj-body><mj-section><mj-column><mj-text><p>We recieve the the Aurorabrew on Monday. TODO price.</p><p><a href="https://a.test/ok">Fine</a> <a href="https://a.test/gone">Gone</a> <a href="{{ unsubscribe }}">Unsubscribe</a></p></mj-text></mj-column></mj-section></mj-body></mjml>',
  })
  // The server's answer is its own tests' business (LinkChecksTest); here it is given.
  let asked: string[] = []
  await page.route('**/link-checks', async (route) => {
    asked = route.request().postDataJSON().urls
    await route.fulfill({
      json: [
        { url: 'https://a.test/ok', ok: true, status: 200, final_url: 'https://a.test/ok/', redirects: 1, error: null },
        { url: 'https://a.test/gone', ok: false, status: 404, final_url: null, redirects: 0, error: null },
      ],
    })
  })
  await injectToken(page, owner.token)
  await page.goto(`${url}/t/${template.id}`)
  await page.getByRole('group', { name: 'Preview' }).getByRole('button', { name: 'QA' }).click()
  await expect(page.getByRole('list', { name: 'Checks' })).toContainText('2 things to check in the copy')

  await page.getByRole('group', { name: 'QA section' }).getByRole('button', { name: /^Links/ }).click()
  await page.getByRole('button', { name: 'Check links' }).click()
  const links = page.getByRole('list', { name: 'Links' })
  await expect(links.locator('> li').filter({ hasText: 'https://a.test/gone' })).toContainText('404 Not found')
  await expect(links.locator('> li').filter({ hasText: 'https://a.test/ok' })).toContainText('1 redirect to https://a.test/ok/')
  await expect(page.getByText('1 address of 2 did not answer well.')).toBeVisible()
  // Only whole web addresses are sent: the ESP's tag is not one.
  expect(asked).toEqual(['https://a.test/ok', 'https://a.test/gone'])

  await page.getByRole('group', { name: 'QA section' }).getByRole('button', { name: 'Text version' }).click()
  const copy = page.getByRole('region', { name: 'To check in the copy' })
  await expect(copy).toContainText('the the is said twice')
  await expect(copy).toContainText('TODO looks like placeholder text')

  await page.getByRole('button', { name: 'Check spelling' }).click()
  const misspelt = page.getByRole('list', { name: 'Misspellings' })
  await expect(misspelt.getByRole('listitem').filter({ hasText: 'recieve' })).toContainText('receive')
  // A client's own word is ignored from then on, in this browser.
  await misspelt.getByRole('button', { name: 'Ignore “Aurorabrew”' }).click()
  await expect(misspelt).not.toContainText('Aurorabrew')
  await page.reload()
  await page.getByRole('group', { name: 'Preview' }).getByRole('button', { name: 'QA' }).click()
  await page.getByRole('group', { name: 'QA section' }).getByRole('button', { name: 'Text version' }).click()
  await page.getByRole('button', { name: 'Check spelling' }).click()
  await expect(page.getByRole('list', { name: 'Misspellings' })).toContainText('recieve')
  await expect(page.getByRole('list', { name: 'Misspellings' })).not.toContainText('Aurorabrew')
})
