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

test('a look saved from an email image is offered to a pop-up’s countdown, and the reverse', async ({ page }) => {
  const token = await apiLogin('admin')
  const agency = '/agencies/northwind-studio'
  const ws = await api(token, 'POST', `${agency}/workspaces`, { name: `Looks ${uid()}` })
  const base = `${agency}/workspaces/${ws.slug}`
  const countdown = await api(token, 'POST', `${base}/countdowns`, {
    name: 'Sale ends', mode: 'deadline', ends_at: new Date(Date.now() + 3 * 86_400_000).toISOString(), after: 'zero',
  })
  const popup = await api(token, 'POST', `${base}/popups`, {
    name: 'Sale',
    kind: 'modal',
    data: {
      root: { props: { background: '#ffffff', color: '#16171a', font: '', headingFont: '', width: 480, padding: 32, align: 'left', close: true } },
      content: [{ type: 'Countdown', props: { id: 'Countdown-1', countdown: countdown.id, units: 'dhms', labels: true, dayLabel: 'Days', hourLabel: 'Hours', minuteLabel: 'Minutes', secondLabel: 'Seconds', align: '' } }],
    },
  })

  // The email image starts from a preset: tiles per digit, split, on the email's background.
  await injectToken(page, token)
  await page.goto(`/a/northwind-studio/w/${ws.slug}/countdowns`)
  await page.getByRole('button', { name: 'Email image of Sale ends' }).click()
  const dialog = page.getByRole('dialog')
  // What only the image has stays as typed, even beside a field that does not validate yet.
  await dialog.getByLabel('Width (px)').fill('400')
  await dialog.getByRole('textbox', { name: 'Days', exact: true }).fill('Tage')
  await dialog.getByLabel('Space between units (px)').fill('99')
  await dialog.getByLabel('Start from a look').selectOption({ label: 'Flip tiles' })
  await expect(dialog.getByLabel('Width (px)')).toHaveValue('400')
  await expect(dialog.getByRole('textbox', { name: 'Days', exact: true })).toHaveValue('Tage')
  await expect(dialog.getByLabel('Layout', { exact: true })).toHaveValue('digits')
  await expect(dialog.getByLabel('Split tiles (a darker lower half)')).toBeChecked()
  await dialog.getByLabel('Tile colour', { exact: true }).fill('#16171A')
  await dialog.getByLabel('Digits', { exact: true }).fill('#F5C518')

  // Kept as one of the client's looks, then saved on the image.
  await dialog.getByRole('button', { name: 'Save as look' }).click()
  await dialog.getByLabel('Look name').fill('Night flip')
  await dialog.getByLabel('Look name').press('Enter')
  await expect(page.getByText('Saved the look “Night flip”')).toBeVisible()
  await dialog.getByRole('button', { name: 'Save look', exact: true }).click()
  await expect(dialog).toBeHidden()
  const [saved] = await api(token, 'GET', `${base}/countdowns`)
  expect(saved.gif).toMatchObject({ width: 400, layout: 'digits', split: true, tile: '#16171A', color: '#F5C518', separator: 'none', labels: { d: 'Tage' } })
  await expect(page.getByRole('heading', { name: 'Saved looks' })).toBeVisible()
  await expect(page.getByText('Night flip', { exact: true })).toBeVisible()

  // The pop-up's countdown wears it from its Preset list.
  await page.goto(`/a/northwind-studio/w/${ws.slug}/popups/${popup.id}`)
  const cd = page.frameLocator('iframe#preview-frame').locator('.mp-countdown')
  await expect(cd).toHaveClass(/mp-cd-boxes/)
  await cd.click()
  const settings = page.getByRole('complementary', { name: 'Settings' })
  await settings.getByLabel('Preset (sets the look below)').selectOption({ label: 'Saved: Night flip' })
  await expect(cd).toHaveClass(/mp-cd-digits/)
  await expect(cd).toHaveClass(/mp-cd-split/)

  // And a look made in the pop-up is saved from there.
  await settings.getByRole('button', { name: 'Save this look' }).click()
  await settings.getByLabel('Look name').fill('Pop-up flip')
  await settings.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved the look “Pop-up flip”')).toBeVisible()
  const looks = await api(token, 'GET', `${base}/looks?kind=countdown`)
  expect(looks.map((l: { name: string }) => l.name)).toEqual(['Night flip', 'Pop-up flip'])
  expect(looks[1].settings).toMatchObject({ layout: 'digits', split: true, background: '#16171a', color: '#f5c518' })
})
