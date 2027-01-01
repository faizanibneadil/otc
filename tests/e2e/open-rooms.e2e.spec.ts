import { type Browser, expect, type Page, test } from '@playwright/test'

// The rules of names and PINs are covered in tests/rooms.

// One IP address may create only 10 rooms a minute, so every test gets its own
test.beforeEach(async ({ context }) => {
  const byte = () => Math.floor(Math.random() * 256)
  await context.setExtraHTTPHeaders({ 'CF-Connecting-IP': `10.${byte()}.${byte()}.${byte()}` })
})

const uniqueName = (start: string) => `${start} ${Math.random().toString(36).slice(2, 8)}`
const dialog = (page: Page) => page.getByRole('dialog', { name: 'New room' })
const entry = (page: Page, name: string) =>
  page
    .getByRole('region', { name: 'Open rooms' })
    .getByRole('link', { name: new RegExp(name, 'i') })

async function openHome(browser: Browser) {
  const page = await (await browser.newContext()).newPage()
  await page.goto('/', { waitUntil: 'networkidle' })
  return page
}

async function create(page: Page, name: string, pin?: string) {
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Create a new room' }).click()
  await dialog(page).getByLabel('Name').fill(name)
  if (pin) {
    await dialog(page).getByRole('radio', { name: 'Private' }).check()
    await dialog(page).getByLabel('Choose a 4-digit PIN').fill(pin)
  }
  await dialog(page).getByRole('button', { name: 'Create', exact: true }).click()
}

test('a public room appears on the home page by itself and opens with one click', async ({
  page,
  browser,
}) => {
  const visitor = await openHome(browser)
  const name = uniqueName('Public')
  await create(page, name)
  await expect(page.getByText('1 person')).toBeVisible()
  await expect(page.getByText('Room PIN')).toHaveCount(0)

  await expect(entry(visitor, name).getByLabel('Private')).toHaveCount(0)
  await entry(visitor, name).click()
  await expect(visitor.getByText('2 people')).toBeVisible()
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(name, { ignoreCase: true })
})

test('a private room lets its creator in and asks everyone else for the PIN', async ({
  page,
  browser,
}) => {
  const visitor = await openHome(browser)
  const name = uniqueName('Private')
  await create(page, name, '0427')
  await expect(page.getByRole('status')).toContainText('Room PIN 0427')
  await page.getByLabel('Message', { exact: true }).fill('a secret')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('log')).toContainText('a secret')

  await expect(entry(visitor, name).getByLabel('Private')).toBeVisible()
  await entry(visitor, name).click()
  const pin = visitor.getByLabel('PIN', { exact: true })
  await expect(pin).toBeFocused()
  await pin.fill('1111')
  await pin.press('Enter')
  await expect(visitor.getByRole('alert')).toHaveText('That PIN is not right.')
  await expect(visitor.getByText('a secret')).toHaveCount(0)

  await pin.fill('0427')
  await visitor.getByRole('button', { name: 'Join room' }).click()
  await expect(visitor.getByRole('log')).toContainText('a secret')
  await expect(visitor.getByLabel('Message', { exact: true })).toBeFocused()

  await visitor.reload()
  await expect(visitor.getByRole('log')).toContainText('a secret')

  // The shared link asks for the PIN too
  const invited = await openHome(browser)
  await invited.goto(page.url())
  await expect(invited.getByLabel('PIN', { exact: true })).toBeVisible()
})

test('a taken name is explained, and another one works', async ({ page }) => {
  const name = uniqueName('Taken')
  await create(page, name)
  await expect(page.getByText('1 person')).toBeVisible()
  await create(page, name.toUpperCase())
  await expect(dialog(page).getByText('is already open. Choose another name.')).toBeVisible()
  await expect(dialog(page).getByLabel('Name')).toBeFocused()
  await dialog(page).getByLabel('Name').fill(`${name} 2`)
  await dialog(page).getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByText('1 person')).toBeVisible()
})

test('a private room is not created without a full PIN', async ({ page }) => {
  await create(page, uniqueName('Short'), '12')
  await expect(dialog(page)).toBeVisible()
  await expect(page).toHaveURL('/')
})

test('a room can be opened again under the same name from its closed page', async ({ page }) => {
  const roomId = uniqueName('again').replace(' ', '-')
  await page.goto(`/room/${roomId}`)
  await expect(page.getByRole('heading', { name: 'This room is closed' })).toBeVisible()
  await page.getByRole('button', { name: 'Create a new room' }).click()
  await dialog(page).getByLabel('Name').fill(roomId)
  await dialog(page).getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByText('1 person')).toBeVisible()
})

for (const width of [320, 1280]) {
  test(`the list and the dialog fit ${width}px`, async ({ page, request }) => {
    await request.post('/api/rooms', { data: { name: uniqueName('W'.repeat(20)), pin: '1234' } })
    await page.setViewportSize({ width, height: 568 })
    await page.goto('/', { waitUntil: 'networkidle' })
    await expect(entry(page, 'WWWW').first()).toBeAttached()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await page.getByRole('button', { name: 'Create a new room' }).click()
    await dialog(page).getByRole('radio', { name: 'Private' }).check()
    await dialog(page).getByRole('button', { name: 'Create', exact: true }).scrollIntoViewIfNeeded()
    await expect(dialog(page).getByRole('button', { name: 'Create', exact: true })).toBeInViewport({
      ratio: 1,
    })
  })
}

test('no list shows while no room is open', async ({ page }) => {
  let sendList = (_rooms: object[]) => {}
  await page.routeWebSocket('**/api/rooms', (socket) => {
    sendList = (rooms) => socket.send(JSON.stringify(rooms))
    sendList([{ roomId: 'last-one', isPrivate: false }])
  })
  await page.goto('/')
  const rooms = page.getByRole('region', { name: 'Open rooms' })
  await expect(rooms).toBeVisible()
  sendList([])
  await expect(rooms).toHaveCount(0)
})
