import { test, expect, api, createUser, injectToken, uid } from './fixtures'

// Knowledge: a client's notes and docs in Markdown. Everyone who builds writes them; raw HTML in
// one is text. Every test works in a fresh agency (createUser()).

async function workspaceOf(owner: Awaited<ReturnType<typeof createUser>>) {
  const ws = await api(owner.token, 'POST', `/agencies/${owner.agency.slug}/workspaces`, { name: `Client ${uid()}` })
  return { base: `/agencies/${owner.agency.slug}/workspaces/${ws.slug}`, url: `/a/${owner.agency.slug}/w/${ws.slug}` }
}

test('write a doc in Markdown, read it, find it, delete it', async ({ page }) => {
  const owner = await createUser()
  const ws = await workspaceOf(owner)
  await injectToken(page, owner.token)
  await page.goto(`${ws.url}/knowledge`)
  await expect(page.getByText('No docs yet')).toBeVisible()

  // A new doc opens ready to write.
  await page.getByRole('button', { name: 'New doc' }).click()
  await page.getByRole('dialog').getByLabel('Title').fill('Brand voice')
  await page.getByRole('button', { name: 'Create doc' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Brand voice' })).toBeVisible()
  const body = page.getByLabel('Body')
  await body.fill('## Tone\n\nWarm and **plain**.\n\n- No exclamation marks\n\n<script>window.pwned = 1</script>\n\n[Guide](https://example.com/guide)')

  // The preview reads it as it will be saved.
  await page.getByRole('button', { name: 'Preview' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Tone' })).toBeVisible()
  await page.getByRole('button', { name: 'Write' }).click()

  // Leaving with unsaved changes asks first.
  await page.getByRole('link', { name: 'Knowledge' }).first().click()
  const leave = page.getByRole('dialog', { name: 'Leave without saving?' })
  await expect(leave).toBeVisible()
  await leave.getByRole('button', { name: 'Cancel' }).click()

  await page.keyboard.press('ControlOrMeta+s')
  await expect(page.getByLabel('Body')).toHaveCount(0)
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { level: 2, name: 'Tone' })).toBeVisible()
  await expect(main.locator('strong', { hasText: 'plain' })).toBeVisible()
  await expect(main.getByRole('listitem').filter({ hasText: 'No exclamation marks' })).toBeVisible()
  // Raw HTML is text, never run.
  await expect(main.getByText('<script>window.pwned = 1</script>')).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { pwned?: number }).pwned)).toBeUndefined()
  const link = main.getByRole('link', { name: 'Guide' })
  await expect(link).toHaveAttribute('href', 'https://example.com/guide')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')

  // Edit the title from the page.
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel('Title').fill('Voice and tone')
  await page.getByRole('button', { name: 'Save doc' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Voice and tone' })).toBeVisible()

  // Someone saves while this page holds the older copy: this save is refused and the draft kept.
  await page.waitForTimeout(1100) // updated_at is stored to the second
  const docId = page.url().split('/').pop()
  await api(owner.token, 'PATCH', `${ws.base}/docs/${docId}`, { body: 'Changed elsewhere.' })
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel('Body').fill('My version.')
  await page.getByRole('button', { name: 'Save doc' }).click()
  await expect(page.getByText('saved this doc while you were editing')).toBeVisible()
  await expect(page.getByLabel('Body')).toHaveValue('My version.')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.reload()
  await expect(page.getByRole('main').getByText('Changed elsewhere.')).toBeVisible()

  // The list: search looks in the body too.
  await api(owner.token, 'POST', `${ws.base}/docs`, { title: 'Sending details', body: 'From Klaviyo.' })
  await page.getByRole('link', { name: 'Knowledge' }).first().click()
  await expect(page.getByRole('link', { name: 'Voice and tone' })).toBeVisible()
  await expect(page.getByText('Changed elsewhere.')).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search docs' }).fill('klaviyo')
  await expect(page.getByRole('link', { name: 'Voice and tone' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Sending details' })).toBeVisible()
  await expect(page).toHaveURL(/q=klaviyo/)
  await page.getByRole('searchbox', { name: 'Search docs' }).fill('nothing like it')
  await expect(page.getByText('No docs match')).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search docs' }).fill('')

  // Delete.
  await page.getByRole('link', { name: 'Sending details' }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('dialog', { name: 'Delete this doc?' }).getByRole('button', { name: 'Delete doc' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Knowledge' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Sending details' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Voice and tone' })).toBeVisible()
})
