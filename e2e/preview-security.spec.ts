import { test, expect, api, createUser, injectToken, uid } from './fixtures'
import type { Page } from '@playwright/test'

// The preview shows HTML compiled from MJML that any member of the workspace writes. These tests
// hold the line around it: nothing an email carries may run or take the frame somewhere else,
// in the plain preview (sandbox="") or in Build's (allow-scripts, for click-to-select).

async function workspaceOf(owner: Awaited<ReturnType<typeof createUser>>) {
  const ws = await api(owner.token, 'POST', `/agencies/${owner.agency.slug}/workspaces`, { name: `Preview ${uid()}` })
  const base = `/agencies/${owner.agency.slug}/workspaces/${ws.slug}`
  return { base, url: `/a/${owner.agency.slug}/w/${ws.slug}` }
}

const frame = (page: Page) => page.locator('iframe[title="Email preview"]')
const preview = (page: Page) => page.frameLocator('iframe[title="Email preview"]')
const views = (page: Page) => page.getByRole('group', { name: 'Editor view' })
const outline = (page: Page) => page.getByRole('tree', { name: 'Outline' })
const props = (page: Page) => page.getByRole('region', { name: 'Properties' })
const selectedRow = (page: Page) => outline(page).getByRole('treeitem', { selected: true })

const ELSEWHERE = 'https://elsewhere.example'
const mark = (how: string) => `document.documentElement.setAttribute('data-ran', '${how}')`
// Everything an email could try: a script, a handler, a javascript: link, a refresh, a frame, a form, a base.
const HOSTILE = `<mjml>
  <mj-head>
    <mj-raw><base href="${ELSEWHERE}/base/" target="_self"></mj-raw>
  </mj-head>
  <mj-body>
    <mj-raw>
      <meta http-equiv="refresh" content="0;url=${ELSEWHERE}/refresh">
      <script>${mark('script')}</script>
      <script src="${ELSEWHERE}/script.js"></script>
      <img src="nothing:" onerror="${mark('handler')}">
      <iframe src="${ELSEWHERE}/frame"></iframe>
      <form action="${ELSEWHERE}/form"><button id="send">Send</button></form>
    </mj-raw>
    <mj-section>
      <mj-column>
        <mj-text>Still the email <a id="js" href="javascript:${mark('link')}">js link</a> <a id="self" href="${ELSEWHERE}/link" target="_self">self link</a></mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>`

/** Every request the page (or a frame of it) makes to the other site. There must be none. */
async function watchElsewhere(page: Page) {
  const hits: string[] = []
  await page.route(`${ELSEWHERE}/**`, (route) => {
    hits.push(new URL(route.request().url()).pathname)
    return route.fulfill({ contentType: 'text/html', body: `<p>Taken over</p><script>${mark('elsewhere')}</script>` })
  })
  return hits
}

/** Nothing of the email's ran, and the frame holds no page of the other site. */
async function expectNotTakenOver(page: Page, hits: string[]) {
  // Long enough for a refresh of 0 seconds and for every script to have run, had they been let.
  await page.waitForTimeout(1500)
  await expect(preview(page).getByText('Taken over')).toHaveCount(0)
  await expect(preview(page).locator('html[data-ran]')).toHaveCount(0)
  expect(hits).toEqual([])
}

for (const view of ['Code', 'Build'] as const) {
  test(`nothing in an email runs or navigates the ${view} preview`, async ({ page }) => {
    const owner = await createUser()
    const { base, url } = await workspaceOf(owner)
    const template = await api(owner.token, 'POST', `${base}/templates`, { name: 'Hostile', mjml: HOSTILE })
    const hits = await watchElsewhere(page)
    await injectToken(page, owner.token)
    await page.goto(`${url}/t/${template.id}`)
    await views(page).getByRole('button', { name: view }).click()
    await expect(preview(page).getByText('Still the email')).toBeVisible()
    // The frame never has the app's origin; only Build's runs a script, and only ours.
    await expect(frame(page)).toHaveAttribute('sandbox', view === 'Build' ? 'allow-scripts' : '')
    await expectNotTakenOver(page, hits)
    // The refresh was refused, not just late: the email is still what the frame shows.
    await expect(preview(page).getByText('Still the email')).toBeVisible()

    // What a reader could set off by hand (from the keyboard: it gets past what stops a click).
    for (const id of ['#js', '#send', '#self']) {
      // A refused navigation leaves the frame empty: nothing more to press then.
      if ((await preview(page).locator(id).count()) === 0) break
      await preview(page).locator(id).focus()
      await page.keyboard.press('Enter')
      await expectNotTakenOver(page, hits)
    }
    if (view === 'Build') await expect(preview(page).getByText('Still the email')).toBeVisible()
  })
}

test('a click in the Build preview selects the element, and nothing else can', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  await api(owner.token, 'POST', `${base}/blocks`, {
    name: 'Footer',
    slug: 'footer',
    mjml: '<mj-section><mj-column><mj-text>From the footer block</mj-text></mj-column></mj-section>',
  })
  const source = `<mjml>
  <mj-body>
    <!-- keep me -->
    <mj-section>
      <mj-column>
        <mj-text>First   text</mj-text>
        <mj-button href="https://example.com/go">Go there</mj-button>
      </mj-column>
    </mj-section>
    <mj-include path="footer" />
  </mj-body>
</mjml>`
  const template = await api(owner.token, 'POST', `${base}/templates`, { name: 'Clickable', mjml: source })
  await injectToken(page, owner.token)
  await page.goto(`${url}/t/${template.id}`)

  // In Code the preview is inert: an empty sandbox, and a click selects nothing.
  await views(page).getByRole('button', { name: 'Code' }).click()
  await expect(preview(page).getByText('First text')).toBeVisible()
  await expect(frame(page)).toHaveAttribute('sandbox', '')

  await views(page).getByRole('button', { name: 'Build' }).click()
  await expect(frame(page)).toHaveAttribute('sandbox', 'allow-scripts')
  await expect(selectedRow(page)).toHaveCount(0)

  // A text: selected, its properties forward even from the Add panel, the cursor in its text.
  await page.getByRole('group', { name: 'Side panel' }).getByRole('button', { name: 'Add' }).click()
  // The render that knows its elements follows the switch by a moment.
  await expect(preview(page).locator('[class*="mosso-n-"]').first()).toBeVisible()
  await preview(page).getByText('First text').click()
  await expect(selectedRow(page)).toContainText('First text')
  const content = props(page).getByLabel('Text (HTML allowed)')
  await expect(content).toBeFocused()
  await page.keyboard.press('End')
  await page.keyboard.type(', edited')
  await expect(preview(page).getByText('First text, edited')).toBeVisible()
  await expect(preview(page).locator('[style*="c92a18" i]')).toContainText('First text, edited')

  // A button is selected, not followed.
  await preview(page).getByRole('link', { name: 'Go there' }).click()
  await expect(selectedRow(page)).toContainText('Go there')
  await expect(props(page).getByLabel('Label', { exact: true })).toBeFocused()

  // What a block brought in selects the include: it is edited in the block's own editor.
  await preview(page).getByText('From the footer block').click()
  await expect(selectedRow(page)).toContainText('footer')
  await expect(props(page).getByRole('button', { name: 'Open block' })).toBeVisible()

  // A message that is not from the preview frame, or not a path, selects nothing.
  await page.evaluate(() => {
    window.postMessage({ type: 'mosso:pick', node: '0-0-1-0-0' }, '*')
    const other = document.createElement('iframe')
    other.srcdoc = '<p>other</p>'
    document.body.append(other)
  })
  await page.waitForTimeout(300)
  await expect(selectedRow(page)).toContainText('footer')

  // The HTML tab shows the email, not what Build added to it.
  await page.getByRole('group', { name: 'Preview' }).getByRole('button', { name: 'HTML' }).click()
  await expect(page.getByRole('textbox', { name: 'Compiled HTML' })).toContainText('<!doctype html>')
  await expect(page.getByRole('textbox', { name: 'Compiled HTML' })).not.toContainText('mosso-')

  // Picking wrote nothing but the typed text: the marks stay in the preview.
  await page.keyboard.press('ControlOrMeta+s')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  const saved: string = (await api(owner.token, 'GET', `${base}/templates/${template.id}`)).mjml
  expect(saved).toBe(source.replace('First   text', 'First   text, edited'))
})
