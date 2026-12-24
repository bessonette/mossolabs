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
    expect(stats.totals).toEqual({ views: 2, clicks: 1, closes: 1, submits: 0 })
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
  expect(await (await empty).json()).toEqual({ popups: [], countdowns: [], goals: [] })
  await expect(again.locator('mosso-embed')).toHaveCount(0)
  await later.close()
})

test('countdowns and goals: made on their pages, shown live on the site, changed without a publish', async ({ page, browser }) => {
  const token = await apiLogin('admin')
  const domain = `live-${uid()}.example`
  const agency = '/agencies/northwind-studio'
  const ws = await api(token, 'POST', `${agency}/workspaces`, { name: `Live ${uid()}` })
  const base = `${agency}/workspaces/${ws.slug}`
  await api(token, 'PATCH', base, { embed_domains: [domain] })

  // A countdown, made on the Countdowns page: ten minutes for each visitor.
  await injectToken(page, token)
  await page.goto(`/a/northwind-studio/w/${ws.slug}/countdowns`)
  await page.getByRole('button', { name: 'New countdown' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name').fill('First-visit offer')
  await dialog.getByLabel('Counts down').selectOption('evergreen')
  await dialog.getByLabel('Runs for').fill('10')
  await dialog.getByLabel('At zero').selectOption('text')
  await dialog.getByLabel('Message').fill('The offer has ended.')
  await dialog.getByRole('button', { name: 'Create countdown' }).click()
  await expect(page.getByRole('row', { name: /First-visit offer/ })).toContainText('10 minutes for each visitor')
  const [evergreen] = await api(token, 'GET', `${base}/countdowns`)

  // A deadline a day away, and a goal.
  const deadline = await api(token, 'POST', `${base}/countdowns`, { name: 'Sale ends', mode: 'deadline', ends_at: new Date(Date.now() + 86_400_000).toISOString(), after: 'text', ended_text: 'The sale is over.' })
  const goal = await api(token, 'POST', `${base}/goals`, { name: 'Food bank', current: 3120, target: 5000, format: 'currency', currency: 'USD' })

  const countdown = (id: string, countdown: number) => ({
    type: 'Countdown',
    props: { id, countdown, units: 'hms', labels: true, dayLabel: 'Days', hourLabel: 'Hours', minuteLabel: 'Minutes', secondLabel: 'Seconds' },
  })
  const popup = await api(token, 'POST', `${base}/popups`, {
    name: 'Live bar',
    kind: 'bar_top',
    rules: { trigger: 'load', frequency: 'always' },
    data: {
      root: { props: { close: true } },
      content: [
        countdown('Countdown-deadline', deadline.id),
        countdown('Countdown-evergreen', evergreen.id),
        { type: 'Goal', props: { id: 'Goal-1', goal: goal.id, text: '{current} raised of {target}', position: 'below' } },
      ],
    },
  })
  await api(token, 'POST', `${base}/popups/${popup.id}/publish`)

  /** A new visitor (no cache, no localStorage) on the site. */
  const visit = async () => {
    const context = await browser.newContext()
    await serveSite(context, domain, ws.embed_key)
    const site = await context.newPage()
    await site.goto(`http://${domain}/`)
    return { context, site, embed: site.locator('mosso-embed') }
  }

  const first = await visit()
  await expect(first.embed.getByText('$3,120 raised of $5,000')).toBeVisible()
  // The deadline is a day away (23 hours and change), and ticks.
  const hours = first.embed.locator('[data-mp-countdown="' + deadline.id + '"] [data-mp-unit="h"]')
  await expect(hours).toHaveText(/^2[34]$/)
  const seconds = first.embed.locator('[data-mp-countdown="' + evergreen.id + '"] [data-mp-unit="s"]')
  const before = await seconds.textContent()
  await expect(seconds).not.toHaveText(before ?? '')
  // The evergreen one runs ten minutes from this visitor's first view, kept in their browser.
  await expect(first.embed.locator('[data-mp-countdown="' + evergreen.id + '"] [data-mp-unit="m"]')).toHaveText(/^(09|10)$/)
  expect(await first.site.evaluate((id) => localStorage.getItem(`mosso:c${id}`), evergreen.id)).toMatch(/^\d{13}$/)
  await first.context.close()

  // Renamed in its dialog: the live deadline stays exactly where it was (the inputs show it to the minute).
  await page.goto(`/a/northwind-studio/w/${ws.slug}/countdowns`)
  await page.getByRole('button', { name: 'Sale ends', exact: true }).click()
  await page.getByRole('dialog').getByLabel('Name').fill('Sale ends soon')
  await page.getByRole('dialog').getByRole('button', { name: 'Save countdown' }).click()
  await expect(page.getByRole('button', { name: 'Sale ends soon', exact: true })).toBeVisible()
  expect((await api(token, 'GET', `${base}/countdowns/${deadline.id}`)).ends_at).toBe(deadline.ends_at)

  // No publish: the goal moves and the deadline passes; the next visitor sees both.
  await api(token, 'PATCH', `${base}/goals/${goal.id}`, { current: 4800 })
  await api(token, 'PATCH', `${base}/countdowns/${deadline.id}`, { ends_at: new Date(Date.now() - 60_000).toISOString() })
  const second = await visit()
  await expect(second.embed.getByText('$4,800 raised of $5,000')).toBeVisible()
  await expect(second.embed.getByText('The sale is over.')).toBeVisible()
  await second.context.close()

  // Over, and set to take the pop-up away: the next visitor sees nothing.
  await api(token, 'PATCH', `${base}/countdowns/${deadline.id}`, { after: 'hide_popup' })
  const third = await visit()
  await third.site.waitForResponse((r) => r.url().includes('/config'))
  await third.site.waitForTimeout(500)
  await expect(third.embed).toHaveCount(0)
  await third.context.close()

  // The Goals page has the new number, and says where the goal is used.
  await page.goto(`/a/northwind-studio/w/${ws.slug}/goals`)
  await expect(page.getByRole('row', { name: /Food bank/ })).toContainText('$4,800 of $5,000 (96%)')
  await expect(page.getByRole('row', { name: /Food bank/ })).toContainText('1 pop-up, 1 live')
})

test('a sign-up form: published, filled in on the site, read, exported and deleted under Sign-ups', async ({ page, browser }) => {
  const token = await apiLogin('admin')
  const domain = `club-${uid()}.example`
  const agency = '/agencies/northwind-studio'
  const ws = await api(token, 'POST', `${agency}/workspaces`, { name: `Club ${uid()}` })
  const base = `${agency}/workspaces/${ws.slug}`
  await api(token, 'PATCH', base, { embed_domains: [domain] })
  const popup = await api(token, 'POST', `${base}/popups`, {
    name: 'Coffee club',
    kind: 'modal',
    rules: { trigger: 'load', frequency: 'always' },
    data: {
      root: { props: { close: true } },
      content: [
        { type: 'Heading', props: { id: 'Heading-1', text: 'Join the coffee club', level: 'h2' } },
        {
          type: 'Form',
          props: {
            id: 'Form-1',
            button: 'Join the club',
            done: 'You are in.',
            layout: 'stacked',
            labels: 'above',
            fields: [
              { type: 'EmailField', props: { id: 'EmailField-1', label: 'Email', placeholder: 'you@example.com' } },
              { type: 'TextField', props: { id: 'TextField-1', label: 'First name', required: false, kind: 'given-name' } },
              { type: 'SelectField', props: { id: 'SelectField-1', label: 'Brews with', options: 'Pour-over\nEspresso', required: true } },
              { type: 'ConsentField', props: { id: 'ConsentField-1', text: 'I agree to receive emails.', required: true } },
            ],
          },
        },
      ],
    },
  })
  await api(token, 'POST', `${base}/popups/${popup.id}/publish`)

  // A visitor signs up. The browser's own checks hold the form until it is complete.
  const visitor = await browser.newContext()
  await serveSite(visitor, domain, ws.embed_key)
  const site = await visitor.newPage()
  const tokenFetched = site.waitForResponse((r) => r.url().includes(`/forms/${popup.id}/token`))
  await site.goto(`http://${domain}/`)
  const embed = site.locator('mosso-embed')
  await expect(embed.getByRole('heading', { name: 'Join the coffee club' })).toBeVisible()
  await tokenFetched
  await embed.getByRole('textbox', { name: 'Email' }).fill('Maya@Example.com')
  await embed.getByLabel('First name').fill('Maya')
  await embed.getByLabel('Brews with').selectOption('Espresso')
  await embed.getByRole('button', { name: 'Join the club' }).click()
  await expect(embed.getByText('You are in.')).toBeHidden()
  await embed.getByLabel('I agree to receive emails.').check()
  // A form token must be two seconds old.
  await site.waitForTimeout(2100)
  const sent = site.waitForResponse((r) => r.url().endsWith(`/forms/${popup.id}`) && r.request().method() === 'POST')
  await embed.getByRole('button', { name: 'Join the club' }).click()
  expect((await sent).status()).toBe(200)
  await expect(embed.getByText('You are in.')).toBeVisible()
  await expect(embed.getByRole('textbox', { name: 'Email' })).toBeHidden()
  // Signed up: it does not ask again, even set to show every time.
  await site.reload()
  await expect(site.getByRole('heading', { name: 'The shop' })).toBeVisible()
  await site.waitForTimeout(1000)
  await expect(embed).toHaveCount(0)
  await visitor.close()

  // Sign-ups: the person, their answers and their consent.
  await injectToken(page, token)
  await page.goto(`/a/northwind-studio/w/${ws.slug}/signups`)
  const row = page.getByRole('row', { name: /maya@example\.com/ })
  await expect(row).toContainText('Maya')
  await expect(row).toContainText('Espresso')
  await expect(row).toContainText('Agreed')
  await expect(page.getByText('1 sign-up')).toBeVisible()

  // The CSV.
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export CSV' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(new RegExp(`^${ws.slug}-sign-ups-\\d{4}-\\d{2}-\\d{2}\\.csv$`))
  const csv = await (await file.createReadStream()).toArray()
  const text = Buffer.concat(csv).toString('utf8')
  expect(text).toContain('maya@example.com,"Coffee club",/,Yes,"I agree to receive emails."')
  expect(text.split('\n')[0]).toBe('"Signed up (UTC)",Email,Pop-up,Page,Consent,"Consent wording","Consented at (UTC)","First name","Brews with"')

  // Stats count it.
  const stats = await api(token, 'GET', `${base}/popups/${popup.id}/stats?days=7`)
  expect(stats.totals.submits).toBe(1)

  // A request to be forgotten.
  await page.getByRole('button', { name: 'Delete a person' }).click()
  await page.getByRole('dialog').getByLabel('Email address').fill('maya@example.com')
  await page.getByRole('dialog').getByRole('button', { name: 'Delete their sign-ups' }).click()
  await expect(page.getByText('Deleted 1 sign-up from maya@example.com')).toBeVisible()
  await expect(page.getByText('No sign-ups yet')).toBeVisible()
})
