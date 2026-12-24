import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect, api, apiLogin, injectToken, uid } from './fixtures'
import { API_URL } from '../playwright.config'

// A client's own font: uploaded on the Fonts page (the licence confirmed), offered in the goal's
// email image, and loaded on the client's website by a pop-up that uses it. In a client of its
// own in the seeded (comped) agency, so it can publish.

const API_ORIGIN = API_URL.replace(/\/api\/?$/, '')
const BEBAS = readFileSync(join(__dirname, '../server/resources/fonts/BebasNeue-Regular.ttf'))

// As in embed.spec.ts: the fake site is "public", the e2e API on 127.0.0.1 is not.
test.use({
  launchOptions: {
    args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'],
  },
})

test('a client’s font: uploaded, drawn in an email image, loaded on the site', async ({ page, browser }) => {
  const token = await apiLogin('admin')
  const domain = `type-${uid()}.example`
  const agency = '/agencies/northwind-studio'
  const ws = await api(token, 'POST', `${agency}/workspaces`, { name: `Type ${uid()}` })
  const base = `${agency}/workspaces/${ws.slug}`
  await api(token, 'PATCH', base, { embed_domains: [domain] })
  await api(token, 'POST', `${base}/goals`, { name: 'Food bank', current: 3120, target: 5000, format: 'currency', currency: 'USD' })

  // The Fonts page: the licence has to be confirmed.
  await injectToken(page, token)
  await page.goto(`/a/northwind-studio/w/${ws.slug}/fonts`)
  await page.getByRole('button', { name: 'Add font' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Font file').setInputFiles({ name: 'Aurora-Display.ttf', mimeType: 'font/ttf', buffer: BEBAS })
  await expect(dialog.getByLabel('Name')).toHaveValue(/Aurora/)
  await dialog.getByLabel('Name').fill('Aurora Display')
  await dialog.getByRole('button', { name: 'Add font' }).click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Add font' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('row', { name: /Aurora Display/ })).toBeVisible()
  const [font] = await api(token, 'GET', `${base}/fonts`)
  expect(font).toMatchObject({ name: 'Aurora Display', family: `Mosso F${font.id}`, key: `u:${font.id}` })
  // Its WOFF2 copy is made on the queue (at once in e2e): sites load that, about a third of the size.
  expect(font.url).toMatch(/\.woff2$/)
  expect(font.web_size).toBeLessThan(font.size / 2)

  // The goal's email image, drawn in it.
  await page.goto(`/a/northwind-studio/w/${ws.slug}/goals`)
  await page.getByRole('button', { name: 'Email image of Food bank' }).click()
  const look = page.getByRole('dialog')
  await look.getByLabel('Font').selectOption({ label: 'Aurora Display (this client’s)' })
  await look.getByRole('button', { name: 'Save look' }).click()
  await expect(look).toBeHidden()
  const [goal] = await api(token, 'GET', `${base}/goals`)
  expect(goal.image.font).toBe(`u:${font.id}`)

  // A pop-up whose headings use it, published: the site loads the file from our API.
  const popup = await api(token, 'POST', `${base}/popups`, {
    name: 'Brand type',
    kind: 'modal',
    rules: { trigger: 'load', frequency: 'always' },
    data: {
      root: { props: { close: true, headingFont: `'Mosso F${font.id}', 'Aurora Display', sans-serif` } },
      content: [{ type: 'Heading', props: { id: 'Heading-1', text: 'Winter roast', level: 'h2' } }],
    },
  })
  await api(token, 'POST', `${base}/popups/${popup.id}/publish`)

  const visitor = await browser.newContext()
  await visitor.route(`http://${domain}/**`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><title>Shop</title></head><body><h1>The shop</h1>
        <script src="${API_ORIGIN}/e/loader.js" data-site="${ws.embed_key}" async></script></body></html>`,
    }),
  )
  const site = await visitor.newPage()
  await site.goto(`http://${domain}/`)
  await expect(site.locator('mosso-embed').getByRole('heading', { name: 'Winter roast' })).toBeVisible()
  await expect
    .poll(() => site.evaluate((family) => [...document.fonts].find((f) => f.family.replace(/"/g, '') === family)?.status, `Mosso F${font.id}`))
    .toBe('loaded')
  const heading = site.locator('mosso-embed').getByRole('heading', { name: 'Winter roast' })
  expect(await heading.evaluate((h) => getComputedStyle(h).fontFamily)).toContain(`Mosso F${font.id}`)
  await visitor.close()

  // Back on the Fonts page: where it is used, and what deleting it would change.
  await page.goto(`/a/northwind-studio/w/${ws.slug}/fonts`)
  const row = page.getByRole('row', { name: /Aurora Display/ })
  await expect(row).toContainText('1 pop-up (1 live), 1 goal image')
  await row.getByRole('button', { name: 'Delete Aurora Display 400' }).click()
  const confirm = page.getByRole('dialog')
  await expect(confirm).toContainText('Live on the client’s site in “Brand type”')
  await expect(confirm).toContainText('In the email image of “Food bank”, including emails already sent')
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  await expect(confirm).toBeHidden()
})
