import { test, expect, api, apiLogin, injectToken, uid } from './fixtures'

// A client changes a goal's numbers through a private link, with no account; the agency sees the
// change, puts a wrong one back and turns the link off. The secret is after the `#`, so no request
// address ever carries it.

test('a client’s update link: made, used without an account, restored, turned off', async ({ page, browser }) => {
  const token = await apiLogin('admin')
  const agency = '/agencies/northwind-studio'
  const ws = await api(token, 'POST', `${agency}/workspaces`, { name: `Giving ${uid()}` })
  const base = `${agency}/workspaces/${ws.slug}`
  const goal = await api(token, 'POST', `${base}/goals`, { name: 'Food bank', current: 3120, target: 5000, format: 'currency', currency: 'USD', supporters: 40 })

  // The agency makes a link on the Goals page: shown once.
  await injectToken(page, token)
  await page.goto(`/a/northwind-studio/w/${ws.slug}/goals`)
  await page.getByRole('button', { name: 'Update links for Food bank' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('No links yet.')
  await dialog.getByLabel('Who it is for').fill('Food bank office')
  await dialog.getByRole('button', { name: 'Make link' }).click()
  const field = dialog.getByLabel('Update link for Food bank office')
  await expect(field).toHaveValue(/\/u#[A-Za-z0-9]{40}$/)
  const url = await field.inputValue()
  const secret = url.slice(url.indexOf('#') + 1)
  await expect(dialog.getByText('Not used yet')).toBeVisible()

  // The client, in a browser with no session.
  const visitor = await browser.newContext()
  const client = await visitor.newPage()
  const addresses: string[] = []
  client.on('request', (r) => addresses.push(r.url()))
  await client.goto(`/u#${secret}`)
  await expect(client.getByRole('heading', { name: 'Food bank' })).toBeVisible()
  await expect(client.getByText('$3,120 of $5,000')).toBeVisible()
  await client.getByLabel('Total so far (USD)').fill('34,000') // a slip
  await client.getByLabel('Supporters (optional)').fill('44')
  await client.getByRole('button', { name: 'Save' }).click()
  await expect(client.getByText('Saved. The website shows it within a minute.')).toBeVisible()
  await expect(client.getByText('$34,000 of $5,000')).toBeVisible()
  await expect(client.getByText('Food bank office ·')).toBeVisible()
  expect((await api(token, 'GET', `${base}/goals/${goal.id}`)).current).toBe(34000)
  expect(addresses.length).toBeGreaterThan(0)
  expect(addresses.filter((a) => a.includes(secret))).toEqual([])

  // The agency sees it and puts it back.
  await page.reload()
  await page.getByRole('button', { name: 'Update links for Food bank' }).click()
  await expect(dialog.getByText(/Last used/)).toBeVisible()
  await expect(dialog.getByText('Food bank office ·')).toBeVisible()
  await dialog.getByRole('button', { name: 'Restore' }).click()
  await expect(page.getByText('Put back $3,120')).toBeVisible()
  const after = await api(token, 'GET', `${base}/goals/${goal.id}`)
  expect([after.current, after.supporters]).toEqual([3120, 40])

  // Turned off, the link stops working at once.
  await dialog.getByRole('button', { name: 'Turn off the link for Food bank office' }).click()
  await page.getByRole('dialog', { name: 'Turn off this link?' }).getByRole('button', { name: 'Turn off link' }).click()
  await expect(page.getByText('Turned off the link for “Food bank office”')).toBeVisible()
  await client.reload()
  await expect(client.getByRole('heading', { name: 'This link does not work' })).toBeVisible()
  await visitor.close()
})
