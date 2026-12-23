import { test, expect, api, createUser, injectToken, uid } from './fixtures'
import type { Page } from '@playwright/test'

// The Build view: a second way to edit a template's MJML, by small splices of the same text.
// Every test works in a fresh agency (createUser()).

async function workspaceOf(owner: Awaited<ReturnType<typeof createUser>>) {
  const ws = await api(owner.token, 'POST', `/agencies/${owner.agency.slug}/workspaces`, { name: `Visual ${uid()}` })
  const base = `/agencies/${owner.agency.slug}/workspaces/${ws.slug}`
  return { base, url: `/a/${owner.agency.slug}/w/${ws.slug}` }
}

const preview = (page: Page) => page.frameLocator('iframe[title="Email preview"]')
const views = (page: Page) => page.getByRole('group', { name: 'Editor view' })
const outline = (page: Page) => page.getByRole('tree', { name: 'Outline' })
const props = (page: Page) => page.getByRole('region', { name: 'Properties' })
const rows = (page: Page) => outline(page).getByRole('treeitem')
const code = (page: Page) => page.getByRole('textbox', { name: 'MJML' })

async function add(page: Page, name: string) {
  await page.getByRole('group', { name: 'Side panel' }).getByRole('button', { name: 'Add' }).click()
  // A palette item's name is its label, then its description.
  await page.getByRole('region', { name: 'Add elements' }).getByRole('button', { name: new RegExp(`^${name}\\b`) }).click()
}

test('build an email from an empty one without writing MJML', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  await api(owner.token, 'POST', `${base}/blocks`, {
    name: 'Promo',
    slug: 'promo',
    mjml: '<mj-section><mj-column><mj-text>Promo from the block</mj-text></mj-column></mj-section>',
  })
  const template = await api(owner.token, 'POST', `${base}/templates`, { name: 'Built', mjml: '<mjml><mj-body></mj-body></mjml>' })
  await injectToken(page, owner.token)
  await page.goto(`${url}/t/${template.id}`)
  await views(page).getByRole('button', { name: 'Build' }).click()
  await expect(page.getByText('Nothing here yet.')).toBeVisible()

  // A text in an empty body: the section and column appear around it, and it is selected.
  await add(page, 'Text')
  await expect(rows(page)).toHaveCount(3)
  await expect(rows(page).nth(0)).toContainText('Section')
  await expect(rows(page).nth(1)).toContainText('Column')
  await expect(outline(page).getByRole('treeitem', { selected: true })).toContainText('Text')
  // Typed key by key: the field keeps its focus while every keystroke rewrites the source.
  const content = props(page).getByLabel('Text (HTML allowed)')
  await content.fill('')
  await content.pressSequentially('Hello from Build')
  await expect(content).toBeFocused()
  await expect(content).toHaveValue('Hello from Build')
  await props(page).getByRole('group', { name: 'Colour: brand colours', exact: true }).getByRole('button', { name: 'color-primary' }).click()

  await add(page, 'Button')
  await props(page).getByLabel('Label', { exact: true }).fill('Go now')
  const link = props(page).getByLabel('Link', { exact: true })
  await link.fill('')
  await link.pressSequentially('https://example.com/go')
  await expect(link).toBeFocused()
  // That typing is one step: undo puts the snippet's link back, redo brings the typed one.
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(link).toHaveValue('https://')
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(link).toHaveValue('https://example.com/go')
  await add(page, 'Promo')
  await expect(rows(page)).toHaveCount(5)
  await expect(rows(page).nth(4)).toContainText('promo')

  await expect(preview(page).getByText('Hello from Build')).toBeVisible()
  await expect(preview(page).getByRole('link', { name: 'Go now' })).toHaveAttribute('href', 'https://example.com/go')
  await expect(preview(page).getByText('Promo from the block')).toBeVisible()
  // Build's preview runs one script, ours (click to select), and never has the app's origin.
  await expect(page.locator('iframe[title="Email preview"]')).toHaveAttribute('sandbox', 'allow-scripts')

  // The same document in code.
  await views(page).getByRole('button', { name: 'Code' }).click()
  await expect(code(page)).toContainText('<mj-text color="var(--color-primary)">Hello from Build</mj-text>')
  await expect(code(page)).toContainText('<mj-button href="https://example.com/go">Go now</mj-button>')
  await expect(code(page)).toContainText('<mj-include path="promo" />')
  await page.keyboard.press('ControlOrMeta+s')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
})

test('reorder, delete and undo in the outline', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  const template = await api(owner.token, 'POST', `${base}/templates`, {
    name: 'Order',
    mjml: `<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        <mj-text>First</mj-text>
        <mj-text>Second</mj-text>
        <mj-text>Third</mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`,
  })
  await injectToken(page, owner.token)
  await page.goto(`${url}/t/${template.id}`)
  await views(page).getByRole('button', { name: 'Build' }).click()
  const order = () => rows(page).filter({ hasText: /First|Second|Third/ }).allTextContents()

  // The toolbar's Move up.
  await rows(page).filter({ hasText: 'Second' }).click()
  await page.getByRole('button', { name: 'Move up' }).click()
  await expect.poll(order).toEqual(['TextSecond', 'TextFirst', 'TextThird'])
  // The keyboard: Alt+Down moves the selection's element back.
  await outline(page).getByRole('treeitem', { selected: true }).click()
  await page.keyboard.press('Alt+ArrowDown')
  await expect.poll(order).toEqual(['TextFirst', 'TextSecond', 'TextThird'])
  // Drag Third above First.
  await rows(page).filter({ hasText: 'Third' }).dragTo(rows(page).filter({ hasText: 'First' }), { targetPosition: { x: 40, y: 3 } })
  await expect.poll(order).toEqual(['TextThird', 'TextFirst', 'TextSecond'])
  await expect(preview(page).getByText('Third')).toBeVisible()

  // Delete, then undo brings it back.
  await rows(page).filter({ hasText: 'First' }).click()
  await page.keyboard.press('Delete')
  await expect.poll(order).toEqual(['TextThird', 'TextSecond'])
  await expect(outline(page).getByRole('treeitem', { selected: true })).toContainText('Second')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(order).toEqual(['TextThird', 'TextFirst', 'TextSecond'])
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect.poll(order).toEqual(['TextThird', 'TextSecond'])
  // Back past the delete and the drag: the source is the saved one again.
  await page.keyboard.press('ControlOrMeta+z')
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(order).toEqual(['TextFirst', 'TextSecond', 'TextThird'])
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
})

test('an edit in Build changes only the tag it edits', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  const tag = '<mj-button href="https://example.com/vip"   align=\'left\'>'
  const source = `<mjml>
  <mj-body>
    <!-- Header: do not touch -->
       <mj-include path="header" />
    {{#if vip}}
      <mj-section>
          <mj-column>
        <mj-text>Hello,   VIP</mj-text>
            ${tag}See your perks</mj-button>
          </mj-column>
      </mj-section>
    {{/if}}
  </mj-body>
</mjml>
`
  const template = await api(owner.token, 'POST', `${base}/templates`, { name: 'Careful', mjml: source })
  // The original, as stored (the API trims the trailing newline).
  const mjml: string = template.mjml
  await injectToken(page, owner.token)
  await page.goto(`${url}/t/${template.id}`)
  await views(page).getByRole('button', { name: 'Build' }).click()

  // The comment and the ESP tags are rows of their own.
  await expect(rows(page).filter({ hasText: 'Header: do not touch' })).toBeVisible()
  await expect(rows(page).filter({ hasText: '{{#if vip}}' })).toBeVisible()
  await rows(page).filter({ hasText: 'See your perks' }).click()
  await props(page).getByLabel('Link', { exact: true }).fill('https://example.com/vip?ref=email')
  await props(page).getByRole('group', { name: 'Background: brand colours', exact: true }).getByRole('button', { name: 'color-primary' }).click()
  // Switching views never changes the source.
  await views(page).getByRole('button', { name: 'Code' }).click()
  await views(page).getByRole('button', { name: 'Build' }).click()
  await page.keyboard.press('ControlOrMeta+s')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()

  const saved: string = (await api(owner.token, 'GET', `${base}/templates/${template.id}`)).mjml
  const at = mjml.indexOf(tag)
  expect(saved.slice(0, at)).toBe(mjml.slice(0, at))
  expect(saved.endsWith(mjml.slice(at + tag.length))).toBe(true)
  expect(saved.slice(at, saved.length - (mjml.length - at - tag.length))).toBe(
    '<mj-button href="https://example.com/vip?ref=email"   align=\'left\' background-color="var(--color-primary)">',
  )
})

test('the preview outlines the selection, and Show in code finds it', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  const template = await api(owner.token, 'POST', `${base}/templates`, {
    name: 'Outlined',
    mjml: '<mjml>\n  <mj-body>\n    <mj-section>\n      <mj-column>\n        <mj-text>Pick me</mj-text>\n      </mj-column>\n    </mj-section>\n  </mj-body>\n</mjml>\n',
  })
  await injectToken(page, owner.token)
  await page.goto(`${url}/t/${template.id}`)
  await views(page).getByRole('button', { name: 'Build' }).click()
  await rows(page).filter({ hasText: 'Pick me' }).click()
  await expect(preview(page).locator('[style*="c92a18" i]')).toHaveCount(1)
  await expect(preview(page).locator('[style*="c92a18" i]')).toContainText('Pick me')
  // Only the preview: the document is unchanged.
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()

  await props(page).getByRole('button', { name: 'Show in code' }).click()
  await expect(code(page)).toBeFocused()
  await expect(code(page)).not.toContainText('mosso-builder-selected')
  // Code -> Build selects what is under the cursor.
  await page.keyboard.press('ArrowUp')
  await views(page).getByRole('button', { name: 'Build' }).click()
  await expect(outline(page).getByRole('treeitem', { selected: true })).toContainText('Column')
})

test('a row of the outline duplicates its element', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  const mjml = '<mjml>\n  <mj-body>\n    <mj-section>\n      <mj-column>\n        <!-- keep me -->\n        <mj-text>One</mj-text>\n        <mj-button href="https://example.com">Two</mj-button>\n      </mj-column>\n    </mj-section>\n  </mj-body>\n</mjml>\n'
  const template = await api(owner.token, 'POST', `${base}/templates`, { name: 'Copies', mjml })
  await injectToken(page, owner.token)
  await page.goto(`${url}/t/${template.id}`)
  await views(page).getByRole('button', { name: 'Build' }).click()

  // The button on the row, without selecting it first: the copy lands after it and is selected.
  const one = rows(page).filter({ hasText: 'One' })
  await one.hover()
  await one.getByRole('button', { name: 'Duplicate Text' }).click()
  await expect(rows(page).filter({ hasText: 'One' })).toHaveCount(2)
  await expect(rows(page).filter({ hasText: 'One' }).nth(1)).toHaveAttribute('aria-selected', 'true')

  // A whole section, with everything in it.
  await rows(page).filter({ hasText: 'Section' }).first().hover()
  await rows(page).filter({ hasText: 'Section' }).first().getByRole('button', { name: 'Duplicate Section' }).click()
  await expect(rows(page).filter({ hasText: 'Two' })).toHaveCount(2)

  // Only copies were added: the source is the original with the new lines spliced in.
  await page.keyboard.press('ControlOrMeta+s')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  const saved: string = (await api(owner.token, 'GET', `${base}/templates/${template.id}`)).mjml
  const text = '        <mj-text>One</mj-text>\n'
  const section = mjml.slice(mjml.indexOf('    <mj-section>'), mjml.indexOf('  </mj-body>')).replace(text, text + text)
  // (The API trims the trailing newline.)
  expect(saved).toBe(mjml.replace(text, text + text).replace('  </mj-body>', section + '  </mj-body>').trimEnd())
})
