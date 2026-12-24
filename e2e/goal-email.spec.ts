import { test, expect, api, apiLogin, injectToken, uid } from './fixtures'

// A goal in an email: its image (drawn by the API at each open with the numbers of that moment),
// its look on the Goals page, the Build palette and the editor's preview, and an open counted from
// the live URL. In a client of its own in the seeded agency (comped, so opens count).

test('a goal’s email image: its look, the Build palette, the preview and opens', async ({ page, request }) => {
  const token = await apiLogin('admin')
  const agency = '/agencies/northwind-studio'
  const ws = await api(token, 'POST', `${agency}/workspaces`, { name: `Appeal ${uid()}` })
  const base = `${agency}/workspaces/${ws.slug}`
  const goal = await api(token, 'POST', `${base}/goals`, { name: 'Food bank', current: 3120, target: 5000, format: 'currency', currency: 'USD', supporters: 312 })
  expect(goal.slug).toBe('food-bank')

  // The look, beside the image as the API draws it (at twice the width it is shown at).
  await injectToken(page, token)
  await page.goto(`/a/northwind-studio/w/${ws.slug}/goals`)
  await page.getByRole('button', { name: 'Email image of Food bank' }).click()
  const dialog = page.getByRole('dialog')
  const image = dialog.getByRole('img', { name: 'The goal as emails show it' })
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(960)
  await expect(dialog.locator('code')).toHaveText('<mj-image src="goal:food-bank" width="480px" alt="Food bank" />')

  await dialog.getByLabel('Shape').selectOption({ label: 'Thermometer' })
  await dialog.getByLabel('Fill', { exact: true }).fill('#C8102E')
  await dialog.getByLabel('Second line', { exact: true }).fill('{supporters} donors')
  await dialog.getByRole('button', { name: 'Save look' }).click()
  await expect(dialog).toBeHidden()
  const [saved] = await api(token, 'GET', `${base}/goals`)
  expect(saved.image).toMatchObject({ shape: 'thermometer', fill: '#C8102E', supporters_text: '{supporters} donors' })

  // Added from the Build view's palette: an image of the goal, previewed with the banded image.
  const template = await api(token, 'POST', `${base}/templates`, { name: 'Appeal', mjml: '<mjml><mj-body></mj-body></mjml>' })
  await page.goto(`/a/northwind-studio/w/${ws.slug}/t/${template.id}`)
  await page.getByRole('group', { name: 'Editor view' }).getByRole('button', { name: 'Build' }).click()
  await page.getByRole('group', { name: 'Side panel' }).getByRole('button', { name: 'Add' }).click()
  await page.getByRole('region', { name: 'Add elements' }).getByRole('button', { name: /^Food bank\b/ }).click()
  await expect(page.getByRole('region', { name: 'Properties' }).getByLabel('Image: client image')).toHaveValue('goal:food-bank')
  const shown = page.frameLocator('iframe[title="Email preview"]').locator('img').first()
  await expect(shown).toHaveAttribute('src', saved.preview_image_url)
  await expect.poll(() => shown.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(960)

  // The live image, as a mail client fetches it: never cached, and the open is counted.
  const open = await request.get(saved.image_url)
  expect(open.headers()['content-type']).toBe('image/png')
  expect(open.headers()['cache-control']).toContain('no-store')
  const [after] = await api(token, 'GET', `${base}/goals`)
  expect(after.opens_30d).toBe(1)
  await page.goto(`/a/northwind-studio/w/${ws.slug}/goals`)
  await expect(page.getByRole('row', { name: /Food bank/ })).toContainText('1')
})
