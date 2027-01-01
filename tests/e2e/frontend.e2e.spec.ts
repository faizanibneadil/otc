import { test, expect } from '@playwright/test'

test('homepage hydrates without errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))

  await page.goto('/')
  await expect(page).toHaveTitle('Temporary Chat Rooms, No Sign-Up | OTC One Time Chat')
  await expect(page.locator('h1')).toHaveText('Start a chat that disappears')
  // Join is disabled in the server HTML and enabled by hydration
  await expect(page.getByRole('button', { name: 'Join room' })).toBeEnabled()
  expect(errors).toEqual([])
})

test('homepage content is in the server HTML', async ({ request }) => {
  const response = await request.get('/')
  expect(await response.text()).toContain('Start a chat that disappears')
})

test('unknown paths return a 404 page', async ({ page }) => {
  const response = await page.goto('/missing')
  expect(response?.status()).toBe(404)
  await expect(page).toHaveTitle('Page not found | OTC')
  await expect(page.getByRole('link', { name: 'Go home' })).toBeVisible()
})

test('Create a new room opens the room it created', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' })
  const created = page.waitForResponse('/api/rooms')
  await page.getByRole('link', { name: 'Create a new room' }).click()
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  const { roomId } = await (await created).json()
  await expect(page).toHaveURL(`/room/${roomId}`)
})

test('Create a new room says so when it fails', async ({ page }) => {
  await page.route('/api/rooms', (route) => route.fulfill({ status: 500 }))
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByRole('link', { name: 'Create a new room' }).press('Enter')
  const button = page.getByRole('button', { name: 'Create', exact: true })
  await button.press('Enter')
  await expect(page.getByText('The room could not be created')).toBeVisible()
  await expect(button).toBeEnabled()
  await expect(button).toBeFocused()
})

for (const typed of [
  'friday-plans',
  ' Friday PLANS ',
  '“friday-plans.”',
  'https://otc.devslix.com/room/friday-plans?utm_source=whatsapp',
]) {
  test(`joining with "${typed}" opens the room`, async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByLabel('Room name').fill(typed)
    await page.getByLabel('Room name').press('Enter')
    await expect(page).toHaveURL('/room/friday-plans')
  })
}

for (const typed of ['', '!?', 'https://otc.devslix.com/room/%', 'x'.repeat(31)]) {
  test(`joining with "${typed}" shows an error`, async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' })
    const input = page.getByLabel('Room name')
    await input.fill(typed)
    await input.press('Enter')
    await expect(page.getByText('Type the name of a room')).toBeVisible()
    await expect(input).toBeFocused()
    await expect(page).toHaveURL('/')
  })
}

test('Create and Join are disabled until the JavaScript has loaded', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Join room' })).toBeDisabled()
  await page.getByRole('link', { name: 'Create a new room' }).click()
  await expect(page.getByRole('button', { name: 'Create', exact: true })).toBeDisabled()
  await page.close()
})
