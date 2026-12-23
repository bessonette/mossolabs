import { test, expect, api, apiLogin, injectToken, uid } from './fixtures'
import { API_URL } from '../playwright.config'
import type { BrowserContext } from '@playwright/test'

// Publishing a pop-up and seeing it on a client's website. The "website" is a page Playwright
// serves at http://<domain>/ that loads the real embed script from the e2e API, as a client's
// site would. Publishing needs a paid plan, so this works in the seeded (comped) agency, in a
// client of its own with its own domain.

const API_ORIGIN = API_URL.replace(/\/api\/?$/, '')

// Chrome stops a "public" page (the fake site) loading a script from 127.0.0.1 (Private Network
// Access). A real site loads it from our public API, so the check has nothing to say here.
test.use({
  launchOptions: {
    args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'],
  },
})

/** A client website: one page with the snippet from Settings. */
async function serveSite(context: BrowserContext, domain: string, key: string) {
  await context.route(`http://${domain}/**`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      // A fixed layer over the whole page, like a sticky header or a cookie banner, and page CSS
      // aimed at our classes: the pop-up must stay on top and keep its own look.
      body: `<!doctype html><html><head><title>Shop</title>
        <style>.cover{position:fixed;inset:0;z-index:99999;pointer-events:auto;background:rgba(0,0,0,.05)}
        .mp-popup,.mp-panel,mosso-embed{display:none!important}</style></head>
        <body><div class="cover"></div><h1>The shop</h1>
        <script src="${API_ORIGIN}/e/loader.js" data-site="${key}" async></script></body></html>`,
    }),
  )
}

test('publish a pop-up, see it on the client’s site, count views, clicks and closes, pause it', async ({ page, browser }) => {
  const token = await apiLogin('admin')
  const domain = `shop-${uid()}.example`
  const agency = '/agencies/northwind-studio'
  const ws = await api(token, 'POST', `${agency}/workspaces`, { name: `Site ${uid()}` })
  const base = `${agency}/workspaces/${ws.slug}`
  const popup = await api(token, 'POST', `${base}/popups`, {
    name: 'Winter sale',
    kind: 'modal',
    data: {
      root: { props: { close: true } },
      content: [
        { type: 'Heading', props: { id: 'Heading-1', text: 'Twenty percent off', level: 'h2' } },
        { type: 'Button', props: { id: 'Button-1', label: 'Shop the sale', href: `http://${domain}/sale` } },
      ],
    },
  })

  // Settings: list the website. Publishing refuses until there is one.
  await injectToken(page, token)
  await page.goto(`/a/northwind-studio/w/${ws.slug}/settings`)
  await page.getByLabel('Domains').fill(domain)
  await page.getByRole('button', { name: 'Save domains' }).click()
  await expect(page.getByText('Domains saved')).toBeVisible()
  await expect(page.getByText(`data-site="${ws.embed_key}"`)).toBeVisible()

  // Editor: show it as the page loads, save, publish.
  await page.goto(`/a/northwind-studio/w/${ws.slug}/popups/${popup.id}`)
  await page.getByRole('button', { name: 'Display rules' }).click()
  await page.getByLabel('Show it').selectOption('load')
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect(page.getByText('Unsaved changes')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeDisabled()
  await page.keyboard.press('ControlOrMeta+s')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText(domain)
  await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click()
  await expect(page.getByText('Published version 1')).toBeVisible()
  await expect(page.getByText('Live', { exact: true })).toBeVisible()

  // The client's site: the pop-up in its shadow root, closed by its button, not shown again.
  const visitor = await browser.newContext()
  await serveSite(visitor, domain, ws.embed_key)
  const site = await visitor.newPage()
  await site.goto(`http://${domain}/`)
  const heading = site.getByRole('heading', { name: 'Twenty percent off' })
  await expect(heading).toBeVisible()
  await expect(site.locator('mosso-embed')).toHaveCount(1)
  await site.getByRole('button', { name: 'Close' }).click()
  await expect(heading).toHaveCount(0)
  await expect(site.getByRole('heading', { name: 'The shop' })).toBeVisible()
  await site.reload()
  await expect(site.getByRole('heading', { name: 'The shop' })).toBeVisible()
  await site.waitForTimeout(1000)
  await expect(heading).toHaveCount(0)
  await visitor.close()

  // A second visitor follows the button (the report outlives the page it leaves).
  const buyer = await browser.newContext()
  await serveSite(buyer, domain, ws.embed_key)
  const shop = await buyer.newPage()
  await shop.goto(`http://${domain}/`)
  await shop.getByRole('link', { name: 'Shop the sale' }).click()
  await expect(shop).toHaveURL(`http://${domain}/sale`)
  await buyer.close()

  // The numbers: two views, one click, one close.
  await expect(async () => {
    const stats = await api(token, 'GET', `${base}/popups/${popup.id}/stats?days=7`)
    expect(stats.totals).toEqual({ views: 2, clicks: 1, closes: 1 })
  }).toPass({ timeout: 10_000 })
  await page.getByRole('button', { name: 'Stats' }).click()
  const statsDialog = page.getByRole('dialog', { name: 'Stats' })
  await expect(statsDialog.getByText('50.0%').first()).toBeVisible()
  await statsDialog.getByRole('button', { name: 'Show table' }).click()
  await expect(statsDialog.getByRole('row').nth(1)).toContainText('2')
  await page.keyboard.press('Escape')

  // Another domain gets nothing.
  const stranger = await browser.newContext()
  await serveSite(stranger, `other-${domain}`, ws.embed_key)
  const other = await stranger.newPage()
  // The API answers 403 without CORS headers, so the browser reports a failed request.
  const refused = other.waitForEvent('requestfailed', (r) => r.url().includes('/config'))
  await other.goto(`http://other-${domain}/`)
  await refused
  await expect(other.locator('mosso-embed')).toHaveCount(0)
  await stranger.close()

  // Pause: a new visitor sees nothing.
  await page.getByRole('button', { name: 'Pause' }).click()
  await expect(page.getByText('Paused', { exact: true })).toBeVisible()
  const later = await browser.newContext()
  await serveSite(later, domain, ws.embed_key)
  const again = await later.newPage()
  const empty = again.waitForResponse((r) => r.url().includes('/config'))
  await again.goto(`http://${domain}/`)
  expect(await (await empty).json()).toEqual({ popups: [] })
  await expect(again.locator('mosso-embed')).toHaveCount(0)
  await later.close()
})
