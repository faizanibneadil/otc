import { type Browser, expect, type Locator, type Page, test } from '@playwright/test'

// The rules of names and PINs are covered in tests/rooms.

// One IP address may create only 10 rooms a minute, so every test gets its own
test.beforeEach(async ({ context }) => {
  const byte = () => Math.floor(Math.random() * 256)
  await context.setExtraHTTPHeaders({ 'CF-Connecting-IP': `10.${byte()}.${byte()}.${byte()}` })
})

const uniqueName = (start: string) => `${start} ${Math.random().toString(36).slice(2, 8)}`
const pinInput = (within: Page | Locator) => within.getByLabel('PIN, 6 digits')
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
  await page.getByRole('link', { name: 'Create a new room' }).click()
  await page.getByLabel('Name (optional)').fill(name)
  if (pin) {
    await page.getByRole('radio', { name: 'Private' }).check()
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Choose a PIN')
    await expect(pinInput(page)).toBeFocused()
    await pinInput(page).fill(pin)
  }
  await page.getByRole('button', { name: 'Create', exact: true }).click()
}

test('leaving an empty room deletes it, and a refresh does not', async ({ page, browser }) => {
  const home = await openHome(browser)
  const name = uniqueName('Leaving')
  await create(page, name)
  const input = page.getByLabel('Message', { exact: true })
  await input.fill('hello')
  await input.press('Enter')
  await expect(page.getByRole('log')).toContainText('hello')
  const link = page.url()
  await page.reload()
  await expect(page.getByRole('log')).toContainText('hello')
  await expect(entry(home, name)).toBeVisible()

  await page.getByRole('banner').getByRole('link', { name: 'OTC' }).click()
  await expect(entry(home, name)).toHaveCount(0)
  await page.goto(link)
  await expect(page.getByRole('heading', { name: 'This room is closed' })).toBeVisible()
})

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
  await create(page, name, '042731')
  await expect(page.getByRole('status')).toContainText('Room PIN 042731')
  await page.getByLabel('Message', { exact: true }).fill('a secret')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('log')).toContainText('a secret')

  await expect(entry(visitor, name).getByLabel('Private')).toBeVisible()
  await entry(visitor, name).click()
  const pin = pinInput(visitor)
  await expect(pin).toBeFocused()
  // The last digit submits by itself
  await pin.pressSequentially('111111')
  await expect(visitor.getByRole('alert')).toHaveText('That PIN is not right.')
  await expect(pin).toHaveValue('')
  await expect(pin).toBeFocused()
  await expect(visitor.getByText('a secret')).toHaveCount(0)

  await pin.pressSequentially('042731')
  await expect(visitor.getByRole('log')).toContainText('a secret')
  await expect(visitor.getByLabel('Message', { exact: true })).toBeFocused()

  await visitor.reload()
  await expect(visitor.getByRole('log')).toContainText('a secret')

  // The shared link asks for the PIN too
  const invited = await openHome(browser)
  await invited.goto(page.url())
  await expect(pinInput(invited)).toBeVisible()
})

test('after four wrong PINs the screen counts down until the next try', async ({
  page,
  browser,
}) => {
  await create(page, uniqueName('Guess'), '123456')
  await expect(page.getByRole('status')).toContainText('Room PIN')
  const visitor = await (await browser.newContext()).newPage()
  await visitor.clock.install()
  await visitor.goto(page.url())
  for (let n = 1; n <= 4; n++) {
    await expect(pinInput(visitor)).toHaveValue('')
    await pinInput(visitor).pressSequentially('000000')
    await expect(visitor.getByRole('alert')).toContainText(n < 4 ? 'not right' : 'Too many')
  }
  await expect(visitor.getByText(/^(10:00|9:5\d)$/)).toBeVisible()
  await expect(pinInput(visitor)).toHaveCount(0)
  await visitor.reload()
  await expect(visitor.getByRole('alert')).toContainText('Too many')

  await visitor.clock.runFor(10 * 60_000 + 2000)
  await expect(pinInput(visitor)).toBeFocused()
})

test('a taken name is explained, and another one works', async ({ page }) => {
  const name = uniqueName('Taken')
  await create(page, name)
  await expect(page.getByText('1 person')).toBeVisible()
  // Also found out on the PIN screen, which leads back to the name
  await create(page, name.toUpperCase(), '123456')
  await expect(page.getByText('is already open. Choose another name.')).toBeVisible()
  await expect(page.getByLabel('Name (optional)')).toBeFocused()
  await page.getByLabel('Name (optional)').fill(`${name} 2`)
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByText('1 person')).toBeVisible()
})

test('a private room is not created without a full PIN', async ({ page }) => {
  await create(page, uniqueName('Short'), '12')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Choose a PIN')
  await expect(page).toHaveURL('/create')

  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByLabel('Name (optional)')).toHaveValue(/Short/)
  await page.getByRole('radio', { name: 'Public' }).check()
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByText('1 person')).toBeVisible()
  await expect(page.getByText('Room PIN')).toHaveCount(0)
})

test('a room can be opened again under the same name from its closed page', async ({ page }) => {
  const roomId = uniqueName('again').replace(' ', '-')
  await page.goto(`/room/${roomId}`)
  await expect(page.getByRole('heading', { name: 'This room is closed' })).toBeVisible()
  await page.getByRole('link', { name: 'Create a new room' }).click()
  await page.getByLabel('Name (optional)').fill(roomId)
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByText('1 person')).toBeVisible()
})

for (const width of [320, 1280]) {
  test(`the list and the create screen fit ${width}px`, async ({ page, context }) => {
    const inside = await context.newPage()
    await create(inside, uniqueName('W'.repeat(20)), '123456')
    await expect(inside.getByText('1 person')).toBeVisible()
    await page.setViewportSize({ width, height: 568 })
    await page.goto('/', { waitUntil: 'networkidle' })
    await expect(entry(page, 'WWWW').first()).toBeAttached()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await page.getByRole('link', { name: 'Create a new room' }).click()
    await page.getByRole('radio', { name: 'Private' }).check()
    await page.getByRole('button', { name: 'Next' }).click()
    await page.getByRole('button', { name: 'Create', exact: true }).scrollIntoViewIfNeeded()
    await expect(page.getByRole('button', { name: 'Create', exact: true })).toBeInViewport({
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

test('coming back to the home page asks for the list again, even if the old connection is dead', async ({
  page,
}) => {
  let connections = 0
  await page.routeWebSocket('**/api/rooms', (socket) => {
    // The first connection stays open but never hears of the new room
    const rooms = ++connections > 1 ? [{ roomId: 'new-one', isPrivate: true }] : []
    socket.send(JSON.stringify(rooms))
  })
  await page.goto('/')
  await expect.poll(() => connections).toBe(1)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(entry(page, 'new one')).toBeVisible()
})

test('the list appears and stays current where WebSockets are blocked', async ({
  page,
  context,
}) => {
  let polls = 0
  page.on('request', (request) => void (request.url().endsWith('/api/rooms') && polls++))
  await page.routeWebSocket('**/api/rooms', (socket) => socket.close())
  const name = uniqueName('Blocked')
  const inside = await context.newPage()
  await create(inside, name, '123456')
  await expect(inside.getByText('1 person')).toBeVisible()
  await page.clock.install()
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.clock.runFor(4000)
  await expect(entry(page, name).getByLabel('Private')).toBeVisible()

  await page.route('/api/rooms', (route) => route.fulfill({ json: [] }))
  await page.clock.runFor(21_000)
  await expect(page.getByRole('region', { name: 'Open rooms' })).toHaveCount(0)
  // Each one counts towards the daily requests of the hosting plan
  await page.clock.runFor(60_000)
  expect(polls).toBeLessThanOrEqual(5)
})
