import { readFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { request, type Page } from '@playwright/test'
import { test, expect, api, createUser, injectToken, uid } from './fixtures'

// Workspace images: uploaded in the Images tab, referred to as `asset:name` in MJML, clean in the
// editor (a signed link), banded at their public URL, and pointed at the client's own host on
// export. Every test works in a fresh agency (createUser()).

/** A solid-colour RGB PNG, made here rather than checked in. */
function png(width: number, height: number, [r, g, b]: [number, number, number]): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc = (buf: Buffer) => {
    let c = 0xffffffff
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const sum = Buffer.alloc(4)
    sum.writeUInt32BE(crc(body))
    return Buffer.concat([len, body, sum])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 2, 0, 0, 0], 8) // 8-bit, truecolour, deflate, no filter, no interlace
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => [r, g, b]).flat())])
  const pixels = Buffer.concat(Array.from({ length: height }, () => row))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const TEMPLATE = `<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        <mj-text>Body copy</mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`

async function workspaceOf(owner: Awaited<ReturnType<typeof createUser>>) {
  const ws = await api(owner.token, 'POST', `/agencies/${owner.agency.slug}/workspaces`, { name: `Images ${uid()}` })
  const base = `/agencies/${owner.agency.slug}/workspaces/${ws.slug}`
  return { ws, base, url: `/a/${owner.agency.slug}/w/${ws.slug}` }
}

const preview = (page: Page) => page.frameLocator('iframe[title="Email preview"]')

const upload = (page: Page, name: string, buffer: Buffer) =>
  page.locator('input[type="file"]').setInputFiles({ name, mimeType: 'image/png', buffer })

/** Download the compiled HTML from the Export menu and return it. */
async function exportHtml(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Export' }).click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Download .html' }).click(),
  ])
  return readFileSync((await download.path())!, 'utf8')
}

test('upload an image, use it in a template, export it, then delete it', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  const template = await api(owner.token, 'POST', `${base}/templates`, { name: 'With an image', mjml: TEMPLATE })
  await injectToken(page, owner.token)

  // Upload in the Images tab: the name is slugged, and the list shows its reference.
  await page.goto(`${url}/images`)
  await expect(page.getByText('No images yet')).toBeVisible()
  await upload(page, 'Promo Banner.png', png(60, 30, [200, 80, 40]))
  await expect(page.getByRole('region', { name: 'Uploads' })).toContainText('Uploaded as asset:promo-banner.png')
  const card = page.getByRole('listitem', { name: 'promo-banner.png' })
  await expect(card).toContainText('asset:promo-banner.png')
  await expect(card).toContainText('60 × 30 px')

  // The public URL lasts, needs no token, and is an image (the banded copy).
  const [asset] = await api(owner.token, 'GET', `${base}/assets`)
  await expect(card.getByRole('link', { name: /public copy/ })).toHaveAttribute('href', asset.public_url)
  const anon = await request.newContext()
  const res = await anon.get(asset.public_url)
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toMatch(/^image\/png/)
  await anon.dispose()

  // Insert it into the template at the cursor: the preview shows the clean image, by its signed link.
  await page.goto(`${url}/t/${template.id}`)
  await page.locator('.cm-line', { hasText: /^\s*<mj-column>$/ }).click()
  await page.keyboard.press('End')
  await page.getByRole('button', { name: 'Insert image' }).click()
  await page.getByRole('menuitem', { name: /promo-banner\.png/ }).click()
  await expect(page.locator('.cm-content')).toContainText('<mj-image src="asset:promo-banner.png" alt="" />')
  const img = preview(page).locator('img[src*="/clean"]')
  await expect(img).toHaveCount(1)
  await expect(img).toHaveAttribute('src', /\/api\/assets\/\d+\/clean\?/)
  await page.keyboard.press('ControlOrMeta+s')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()

  // Export with no image host: the banded public URL, never the signed one, and the menu says so.
  await page.getByRole('button', { name: 'Export' }).click()
  await expect(page.getByRole('menu')).toContainText('carry the preview band')
  await page.keyboard.press('Escape')
  let html = await exportHtml(page)
  expect(html).toContain(asset.public_url)
  expect(html).toContain('/api/i/')
  expect(html).not.toContain('/clean')

  // "Set image host" leads to the setting; a manager sets it.
  await page.getByRole('button', { name: 'Export' }).click()
  await page.getByRole('menuitem', { name: 'Set image host' }).click()
  await expect(page).toHaveURL(new RegExp(`${url}/images#image-host$`))
  await page.getByLabel('Image host URL').fill('http://cdn.example.com/email')
  await page.getByRole('button', { name: 'Save image host' }).click()
  await expect(page.getByText('Enter an https:// address')).toBeVisible()
  await page.getByLabel('Image host URL').fill('https://cdn.example.com/email/')
  await page.getByRole('button', { name: 'Save image host' }).click()
  await expect(page.getByText('Image host saved')).toBeVisible()
  await expect(page.getByText('https://cdn.example.com/email/promo-banner.png')).toBeVisible()

  // Now the export points at the client's host.
  await page.goto(`${url}/t/${template.id}`)
  await expect(preview(page).locator('img[src*="/clean"]')).toHaveCount(1)
  html = await exportHtml(page)
  expect(html).toContain('https://cdn.example.com/email/promo-banner.png')
  expect(html).not.toContain('/clean')
  expect(html).not.toContain('/api/i/')

  // Delete it: the editor warns that the email refers to an image that is gone.
  await page.goto(`${url}/images`)
  await page.getByRole('button', { name: 'Delete promo-banner.png' }).click()
  await expect(page.getByRole('dialog')).toContainText('broken image')
  await page.getByRole('dialog').getByRole('button', { name: 'Delete image' }).click()
  await expect(page.getByText('No images yet')).toBeVisible()
  await page.goto(`${url}/t/${template.id}`)
  await expect(page.getByRole('region', { name: 'Issues' })).toContainText(
    'Image "promo-banner.png" is not in this workspace\'s images.',
  )
})

test('a name already in use is offered for replacing; a wrong type is refused before upload', async ({ page }) => {
  const owner = await createUser()
  const { base, url } = await workspaceOf(owner)
  await injectToken(page, owner.token)

  await page.goto(`${url}/images`)
  await upload(page, 'logo.png', png(20, 20, [0, 0, 0]))
  const uploads = page.getByRole('region', { name: 'Uploads' })
  await expect(uploads).toContainText('Uploaded as asset:logo.png')
  const first = (await api(owner.token, 'GET', `${base}/assets`))[0]

  await upload(page, 'logo.png', png(40, 20, [255, 255, 255]))
  await expect(uploads).toContainText('An image named logo.png already exists')
  await uploads.getByRole('button', { name: 'Replace' }).click()
  await expect(uploads.getByText('Uploaded as asset:logo.png')).toHaveCount(2)
  await expect(page.getByRole('listitem', { name: 'logo.png' })).toContainText('40 × 20 px')
  const [replaced] = await api(owner.token, 'GET', `${base}/assets`)
  expect(replaced.public_url).not.toBe(first.public_url)

  // The clean originals, as a zip (fetched with the token, then saved).
  const [zip] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all (.zip)' }).click()])
  expect(zip.suggestedFilename()).toMatch(/-images\.zip$/)
  expect(readFileSync((await zip.path())!).subarray(0, 2).toString()).toBe('PK')

  await page.locator('input[type="file"]').setInputFiles({ name: 'icon.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') })
  await expect(uploads).toContainText('Upload a JPEG, PNG, GIF or WebP image.')
  expect(await api(owner.token, 'GET', `${base}/assets`)).toHaveLength(1)
})
