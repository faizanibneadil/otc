import { test, expect, type Page } from '@playwright/test'

// Joining, bad input and a refused room creation are also covered in frontend.e2e.spec.ts.

/** The box with Create and Join: one in the hero, one before the footer. */
const starter = (page: Page, place: string) =>
  page
    .locator('section')
    .filter({ has: page.getByRole('button', { name: 'Create a new room' }) })
    .nth(place === 'hero' ? 0 : 1)

const open = (page: Page) => page.goto('/', { waitUntil: 'networkidle' })

test('there are two places to start a room', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('button', { name: 'Create a new room' })).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Join room' })).toHaveCount(2)
})

for (const place of ['hero', 'closing']) {
  test.describe(`${place} call to action`, () => {
    test('Create asks for one room and opens it', async ({ page }) => {
      let requests = 0
      await page.route('/api/rooms', async (route) => {
        requests++
        await new Promise((resolve) => setTimeout(resolve, 500))
        await route.fulfill({ status: 201, json: { roomId: 'k7m2x9p4qd' } })
      })
      await open(page)
      await starter(page, place).getByRole('button', { name: 'Create a new room' }).click()
      await expect(page.getByRole('button', { name: 'Creating room…' })).toBeDisabled()
      await expect(page).toHaveURL('/room/k7m2x9p4qd')
      expect(requests).toBe(1)
    })

    test('the Join room button opens the room', async ({ page }) => {
      await open(page)
      const box = starter(page, place)
      await box.getByLabel('Room ID').fill('https://otc.devslix.com/room/k7m2x9p4qd')
      await box.getByRole('button', { name: 'Join room' }).click()
      await expect(page).toHaveURL('/room/k7m2x9p4qd')
    })

    test('a bad ID is explained next to its own input until it is edited', async ({ page }) => {
      await open(page)
      const box = starter(page, place)
      const input = box.getByLabel('Room ID')
      await input.fill('hello')
      await box.getByRole('button', { name: 'Join room' }).click()
      await expect(box.getByRole('alert')).toContainText("That isn't a room ID")
      await expect(input).toHaveAccessibleDescription(/That isn't a room ID/)
      await expect(page.getByText("That isn't a room ID")).toHaveCount(1)

      await input.press('End')
      await input.pressSequentially('x')
      await expect(box.getByRole('alert')).toBeEmpty()
    })
  })
}

test('Create works again after the connection drops', async ({ page }) => {
  await page.route('/api/rooms', (route) => route.abort())
  await open(page)
  const box = starter(page, 'hero')
  const create = box.getByRole('button', { name: 'Create a new room' })
  await create.click()
  await expect(box.getByRole('alert')).toContainText('The room could not be created')

  await page.unroute('/api/rooms')
  await page.route('/api/rooms', (route) =>
    route.fulfill({ status: 201, json: { roomId: 'k7m2x9p4qd' } }),
  )
  await create.click()
  await expect(page).toHaveURL('/room/k7m2x9p4qd')
})

test('a question opens to show its answer', async ({ page }) => {
  await open(page)
  const answer = page.getByText('No. Rooms are for text only.')
  await expect(answer).toBeHidden()
  await page.getByRole('button', { name: 'Can I send photos or files?' }).click()
  await expect(answer).toBeVisible()
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 320, height: 640 } })

  for (const [name, id] of [
    ['Features', 'features'],
    ['Use cases', 'use-cases'],
    ['FAQ', 'faq'],
  ]) {
    test(`the header's ${name} link is on screen and jumps to its section`, async ({ page }) => {
      await open(page)
      const link = page.getByRole('banner').getByRole('link', { name })
      await expect(link).toBeInViewport({ ratio: 1 })
      await link.click()
      await expect(page).toHaveURL(`/#${id}`)
      await expect(page.locator(`#${id}`)).toBeInViewport()
    })
  }
})

test('the tab title follows the page when leaving the 404 page', async ({ page }) => {
  await page.goto('/missing', { waitUntil: 'networkidle' })
  await expect(page).toHaveTitle('Page not found | OTC')
  await page.getByRole('link', { name: 'Go home' }).click()
  await expect(page).toHaveTitle('OTC — One Time Chat')
})

for (const width of [390, 1280]) {
  test(`empty ad slots take no space at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await open(page)
    const slots = page.locator('aside[aria-label="Advertisement"]')
    await expect(slots).toHaveCount(2)
    for (const slot of await slots.all()) {
      await expect(slot).toBeEmpty()
      expect(await slot.boundingBox()).toBeNull()
    }
  })
}

test('every section is in the HTML before any script runs', async ({ request }) => {
  const html = await (await request.get('/')).text()
  for (const text of [
    '<title>OTC — One Time Chat</title>',
    'Create a new room',
    'Join room',
    'Five quiet minutes and the room closes',
    'Selling something online',
    'Give a buyer a room ID instead of your phone number.',
    'Can I send photos or files?',
    // an answer that is closed on screen
    'No. Rooms are for text only.',
    'A DevSlix product',
  ]) {
    expect(html).toContain(text)
  }
})
