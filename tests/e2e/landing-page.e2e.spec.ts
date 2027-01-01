import { test, expect, type Page } from '@playwright/test'

// Joining, bad input and a refused room creation are also covered in frontend.e2e.spec.ts.

const open = (page: Page) => page.goto('/', { waitUntil: 'networkidle' })

for (const [place, name] of [
  ['header', 'Create room'],
  ['panel', 'Create a new room'],
] as const) {
  test(`Create in the ${place} asks for one room and opens it`, async ({ page }) => {
    let requests = 0
    await page.route('/api/rooms', async (route) => {
      requests++
      expect(route.request().postDataJSON()).toEqual({})
      await new Promise((resolve) => setTimeout(resolve, 500))
      await route.fulfill({ status: 201, json: { roomId: 'k7m2x9p4qd' } })
    })
    await open(page)
    await page.getByRole('link', { name, exact: true }).click()
    await page.getByRole('button', { name: 'Create', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Creating…' })).toBeDisabled()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/room/k7m2x9p4qd')
    expect(requests).toBe(1)
  })
}

test('the Join room button opens the room', async ({ page }) => {
  await open(page)
  await page.getByLabel('Room name').fill('https://otc.devslix.com/room/k7m2x9p4qd')
  await page.getByRole('button', { name: 'Join room' }).click()
  await expect(page).toHaveURL('/room/k7m2x9p4qd')
})

test('a bad name is explained next to the input until it is edited', async ({ page }) => {
  await open(page)
  const input = page.getByLabel('Room name')
  await input.fill('!?')
  await page.getByRole('button', { name: 'Join room' }).click()
  await expect(page.getByRole('alert')).toContainText('Type the name of a room')
  await expect(input).toHaveAccessibleDescription(/Type the name of a room/)

  await input.press('End')
  await input.pressSequentially('x')
  await expect(page.getByRole('alert')).toBeEmpty()
})

test('Create works again after the connection drops', async ({ page }) => {
  await page.route('/api/rooms', (route) => route.abort())
  await open(page)
  await page.getByRole('link', { name: 'Create a new room' }).click()
  const create = page.getByRole('button', { name: 'Create', exact: true })
  await create.click()
  await expect(page.getByRole('alert')).toContainText('The room could not be created')

  await page.unroute('/api/rooms')
  await page.route('/api/rooms', (route) =>
    route.fulfill({ status: 201, json: { roomId: 'k7m2x9p4qd' } }),
  )
  await create.click()
  await expect(page).toHaveURL('/room/k7m2x9p4qd')
})

for (const [device, width, height] of [
  ['small phone', 320, 568],
  ['phone on its side', 844, 390],
  ['laptop', 1366, 625],
] as const) {
  test(`a failed Create in the header is explained on screen and can be repeated on a ${device}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.route('/api/rooms', (route) => route.fulfill({ status: 429 }))
    await open(page)
    await page.getByRole('link', { name: 'Create room', exact: true }).press('Enter')
    const create = page.getByRole('button', { name: 'Create', exact: true })
    await create.press('Enter')
    const error = page.getByRole('alert').getByText('The room could not be created')
    await expect(error).toBeInViewport({ ratio: 1 })
    await expect(create).toBeEnabled()
    await expect(create).toBeFocused()

    await page.unroute('/api/rooms')
    await page.route('/api/rooms', (route) =>
      route.fulfill({ status: 201, json: { roomId: 'k7m2x9p4qd' } }),
    )
    await create.press('Enter')
    await expect(page).toHaveURL('/room/k7m2x9p4qd')
  })
}

// Heights are what a browser with its bars showing leaves of the screen
for (const [device, width, height] of [
  ['small phone', 320, 568],
  ['iPhone SE', 375, 553],
  ['iPhone', 390, 664],
  ['phone on its side', 844, 390],
  ['small laptop', 1366, 625],
  ['large screen', 1920, 1080],
] as const) {
  test(`the first view is one screen with its content in the centre on a ${device}`, async ({
    page,
  }) => {
    await page.routeWebSocket('**/api/rooms', (socket) =>
      socket.send(
        JSON.stringify(
          Array.from({ length: 50 }, (_, n) => ({
            roomId: `long-room-name-${n}`,
            isPrivate: true,
          })),
        ),
      ),
    )
    await page.setViewportSize({ width, height })
    await open(page)
    // The rooms fit under the panel, however many there are
    await expect(page.getByRole('link', { name: 'Long Room Name 0' })).toBeInViewport({ ratio: 1 })
    const main = (await page.getByRole('main').boundingBox())!
    expect(Math.abs(main.x + main.width / 2 - width / 2)).toBeLessThanOrEqual(1)
    expect(Math.abs(main.y + main.height / 2 - height / 2)).toBeLessThanOrEqual(1)
    const footer = page.getByRole('contentinfo')
    expect(Math.abs((await footer.boundingBox())!.y - height)).toBeLessThanOrEqual(1)

    for (const name of ['Create room', 'Create a new room'])
      await expect(page.getByRole('link', { name, exact: true })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: 'Join room' })).toBeInViewport({ ratio: 1 })
    await footer.scrollIntoViewIfNeeded()
    await expect(footer.getByText('OTC', { exact: true })).toBeInViewport()
  })
}

for (const width of [320, 390]) {
  test(`no sideways scroll at ${width}px with text at 200%`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await open(page)
    await page.addStyleTag({ content: 'html { font-size: 200% }' })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })
}

test('Create or join a room in the footer goes back to the top', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await page.getByRole('link', { name: 'Create or join a room' }).click()
  await expect(page.getByRole('link', { name: 'Create a new room' })).toBeInViewport()
  expect(await page.evaluate(() => scrollY)).toBe(0)
})

test('Create or join a room in the footer of another page opens the top of the home page', async ({
  page,
}) => {
  await page.goto('/terms', { waitUntil: 'networkidle' })
  await page.getByRole('link', { name: 'Create or join a room' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('link', { name: 'Create a new room' })).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => scrollY)).toBe(0)
})

test('every footer link to a page of this site works', async ({ page, request }) => {
  await open(page)
  const links = page.getByRole('contentinfo').getByRole('link')
  const hrefs = await links.evaluateAll((all) => all.map((link) => link.getAttribute('href')!))
  expect(hrefs).toContain('mailto:help@devslix.com')
  for (const href of hrefs.filter((href) => href.startsWith('/')))
    expect((await request.get(href)).status(), href).toBe(200)
})

test('the header of an open room and of a closed one leads home', async ({ page, request }) => {
  const { roomId } = await (await request.post('/api/rooms')).json()
  for (const [path, ready] of [
    [`/room/${roomId}`, page.getByText('1 person')],
    ['/room/zzzzzzzzzz', page.getByRole('heading', { name: 'This room is closed' })],
  ] as const) {
    await page.goto(path)
    await expect(ready).toBeVisible()
    await page.getByRole('banner').getByRole('link', { name: 'OTC' }).click()
    await expect(page).toHaveURL('/')
    await expect(page.locator('h1')).toHaveText('Start a chat that disappears')
  }
})

test('the tab title follows the page when leaving the 404 page', async ({ page }) => {
  await page.goto('/missing', { waitUntil: 'networkidle' })
  await expect(page).toHaveTitle('Page not found | OTC')
  await page.getByRole('link', { name: 'Go home' }).click()
  await expect(page).toHaveTitle('Temporary Chat Rooms, No Sign-Up | OTC One Time Chat')
})

for (const width of [390, 1280]) {
  test(`the empty ad slot takes no space at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await open(page)
    const slot = page.locator('aside[aria-label="Advertisement"]')
    await expect(slot).toHaveCount(1)
    await expect(slot).toBeEmpty()
    expect(await slot.boundingBox()).toBeNull()
  })
}

test('the page is in the HTML before any script runs', async ({ request }) => {
  const html = await (await request.get('/')).text()
  for (const text of [
    '<title>Temporary Chat Rooms, No Sign-Up | OTC One Time Chat</title>',
    'Create a new room',
    'Join room',
    'by DevSlix',
    'OTC is short for One Time Chat.',
    'help@devslix.com',
  ]) {
    expect(html).toContain(text)
  }
})

test('the doodles cover the first screen, and not the footer', async ({ page, request }) => {
  await open(page)
  const firstScreen = page.getByRole('main').locator('..')
  await expect(firstScreen).toHaveCSS('background-image', /doodles\.svg/)
  await expect(page.getByRole('contentinfo')).toHaveCSS('background-image', 'none')
  const doodles = await request.get('/doodles.svg')
  expect(doodles.headers()['content-type']).toContain('image/svg+xml')
})
