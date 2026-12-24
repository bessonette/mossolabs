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
