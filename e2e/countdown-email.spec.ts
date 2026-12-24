import { test, expect, api, apiLogin, injectToken, uid } from './fixtures'

// A countdown in an email: its image (drawn by the API at each open), its look on the Countdowns
// page, the preview in the email editor, and an open counted from the live URL. In a client of its
// own in the seeded agency (comped, so opens count).

test('a countdown’s email image: its look, the editor’s preview, and opens', async ({ page, request }) => {
  const token = await apiLogin('admin')
  const agency = '/agencies/northwind-studio'
  const ws = await api(token, 'POST', `${agency}/workspaces`, { name: `Mail ${uid()}` })
  const base = `${agency}/workspaces/${ws.slug}`
  const countdown = await api(token, 'POST', `${base}/countdowns`, {
    name: 'Sale ends', mode: 'deadline', ends_at: new Date(Date.now() + 3 * 86_400_000).toISOString(), after: 'zero',
  })
  expect(countdown.slug).toBe('sale-ends')

  // The look, beside the image as the API draws it (at twice the width it is shown at).
  await injectToken(page, token)
  await page.goto(`/a/northwind-studio/w/${ws.slug}/countdowns`)
  await page.getByRole('button', { name: 'Email image of Sale ends' }).click()
  const dialog = page.getByRole('dialog')
  const image = dialog.getByRole('img', { name: 'The countdown as emails show it' })
  await expect(image).toBeVisible()
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(960)
  await expect(dialog.locator('code')).toHaveText('<mj-image src="countdown:sale-ends" width="480px" alt="Sale ends" />')

  await dialog.getByLabel('Background', { exact: true }).fill('#16171A')
  await dialog.getByLabel('Digits', { exact: true }).fill('#FFFFFF')
  await dialog.getByRole('button', { name: 'Save look' }).click()
  await expect(dialog).toBeHidden()
  const [saved] = await api(token, 'GET', `${base}/countdowns`)
  expect(saved.gif).toMatchObject({ background: '#16171A', color: '#FFFFFF' })

  // In an email, the editor's preview shows the banded preview image, which is not counted.
  const template = await api(token, 'POST', `${base}/templates`, {
    name: 'Sale',
    mjml: '<mjml><mj-body><mj-section><mj-column><mj-image src="countdown:sale-ends" width="480px" /></mj-column></mj-section></mj-body></mjml>',
  })
  await page.goto(`/a/northwind-studio/w/${ws.slug}/t/${template.id}`)
  const shown = page.frameLocator('iframe[title="Email preview"]').locator('img').first()
  await expect(shown).toHaveAttribute('src', saved.preview_gif_url)
  await expect.poll(() => shown.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(960)

  // The live image, as a mail client fetches it: never cached, and the open is counted.
  const open = await request.get(saved.gif_url)
  expect(open.headers()['content-type']).toBe('image/gif')
  expect(open.headers()['cache-control']).toContain('no-store')
  const [after] = await api(token, 'GET', `${base}/countdowns`)
  expect(after.opens_30d).toBe(1)
  await page.goto(`/a/northwind-studio/w/${ws.slug}/countdowns`)
  await expect(page.getByRole('row', { name: /Sale ends/ })).toContainText('1')
})

test('the Build view adds a countdown from its palette and offers it as an image source', async ({ page }) => {
  const token = await apiLogin('admin')
  const agency = '/agencies/northwind-studio'
  const ws = await api(token, 'POST', `${agency}/workspaces`, { name: `Build ${uid()}` })
  const base = `${agency}/workspaces/${ws.slug}`
  const countdown = await api(token, 'POST', `${base}/countdowns`, {
    name: 'Sale ends', mode: 'deadline', ends_at: new Date(Date.now() + 3 * 86_400_000).toISOString(), after: 'zero',
  })
  await api(token, 'POST', `${base}/countdowns`, { name: 'Welcome', mode: 'evergreen', duration: 900, after: 'zero' })
  const template = await api(token, 'POST', `${base}/templates`, { name: 'Built', mjml: '<mjml><mj-body></mj-body></mjml>' })

  await injectToken(page, token)
  await page.goto(`/a/northwind-studio/w/${ws.slug}/t/${template.id}`)
  await page.getByRole('group', { name: 'Editor view' }).getByRole('button', { name: 'Build' }).click()
  await page.getByRole('group', { name: 'Side panel' }).getByRole('button', { name: 'Add' }).click()
  const palette = page.getByRole('region', { name: 'Add elements' })
  // Only a countdown to a deadline: an email cannot show an evergreen one.
  await expect(palette.getByRole('button', { name: /^Welcome\b/ })).toHaveCount(0)
  await palette.getByRole('button', { name: /^Sale ends\b/ }).click()

  // An image whose source is the countdown, shown in the preview as the banded preview image.
  const source = page.getByRole('region', { name: 'Properties' }).getByLabel('Image: client image')
  await expect(source).toHaveValue('countdown:sale-ends')
  await expect(source.locator('option', { hasText: 'Countdown: Welcome' })).toHaveCount(0)
  await expect(page.frameLocator('iframe[title="Email preview"]').locator('img').first()).toHaveAttribute('src', countdown.preview_gif_url)

  // A plain image switched to the countdown gets the width it is drawn for, and its name as alt text.
  await page.getByRole('group', { name: 'Side panel' }).getByRole('button', { name: 'Add' }).click()
  await palette.getByRole('button', { name: /^Image\b/ }).click()
  await source.selectOption('countdown:sale-ends')
  await expect(page.getByRole('region', { name: 'Properties' }).getByLabel('Width', { exact: true })).toHaveValue('480px')

  await page.getByRole('group', { name: 'Editor view' }).getByRole('button', { name: 'Code' }).click()
  const code = page.getByRole('textbox', { name: 'MJML' })
  await expect(code).toContainText('<mj-image src="countdown:sale-ends" width="480px" alt="Sale ends" />')
  await expect(code).toContainText(/<mj-image src="countdown:sale-ends"[^>]*width="480px"[^>]*alt="Sale ends"[^>]*\/>[\s\S]*<mj-image src="countdown:sale-ends"/)
})
