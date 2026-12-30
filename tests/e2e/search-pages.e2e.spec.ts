import { test, expect } from '@playwright/test'
import { MAX_MESSAGE_LENGTH } from '../../src/rooms/protocol'

// The pages made for people who come from a search engine. seo.e2e.spec.ts checks their
// canonical links and their place in the sitemap.

// One IP address may create only 10 rooms a minute, so every test gets its own
test.use({
  // oxlint-disable-next-line no-empty-pattern -- Playwright needs the braces
  extraHTTPHeaders: async ({}, use) => {
    const byte = () => Math.floor(Math.random() * 256)
    await use({ 'CF-Connecting-IP': `10.${byte()}.${byte()}.${byte()}` })
  },
})

const pages = [
  {
    path: '/anonymous-chat-room',
    title: 'Anonymous Chat Room, No Registration | OTC',
    heading: 'Anonymous chat room',
    texts: ['What the others in the room see', 'You choose who is in the room'],
  },
  {
    path: '/chat-without-phone-number',
    title: 'Chat Without Giving Your Phone Number | OTC',
    heading: 'Chat without giving your phone number',
    texts: ['Why not just share your number?', 'Stay safe when you deal with a stranger'],
  },
  {
    path: '/disappearing-messages',
    title: 'Self-Destructing Chat Room Online | OTC',
    heading: 'A chat that deletes itself',
    texts: ['When the room deletes itself', 'What can remain'],
  },
  {
    path: '/group-chat-without-app',
    title: 'Temporary Group Chat Without an App | OTC',
    heading: 'Group chat without an app',
    texts: ['How to start the group', 'What to know before you invite everyone'],
  },
  {
    path: '/send-text-from-phone-to-pc',
    title: 'Send Text From Phone to PC Without an App | OTC',
    heading: 'Send text from your phone to your PC',
    texts: ['From phone to computer, step by step', 'What you can send'],
  },
]

for (const { path, title, heading, texts } of pages) {
  test.describe(path, () => {
    test('is complete in the server HTML', async ({ request }) => {
      const response = await request.get(path)
      expect(response.status()).toBe(200)
      const html = await response.text()
      for (const text of [`<title>${title}</title>`, ...texts]) expect(html).toContain(text)
      expect(html).not.toContain('noindex')
    })

    test('opens at the top from How it works and leads to Create, without errors', async ({
      page,
    }) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))

      await page.goto('/how-it-works', { waitUntil: 'networkidle' })
      const main = page.getByRole('main')
      await main.locator(`a[href="${path}"]`).click()
      await expect(page).toHaveURL(path)
      await expect(page).toHaveTitle(title)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
      await expect(page.getByRole('heading', { level: 1 })).toBeInViewport()

      await main.locator('a[href="/"]').click()
      await expect(page).toHaveURL('/')
      await expect(page.getByRole('button', { name: 'Create a new room' })).toBeInViewport({
        ratio: 1,
      })
      expect(errors).toEqual([])
    })

    test('no sideways scroll', async ({ page }) => {
      await page.goto(path)
      await expect(page.locator('h1')).toBeVisible()
      for (const width of [320, 390, 768, 1280]) {
        await page.setViewportSize({ width, height: 800 })
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
          `${width}px`,
        ).toBeLessThanOrEqual(width)
      }
    })
  })
}

test('no two pages share a title, description or main heading', async ({ page }) => {
  const seen: string[] = []
  const all = ['/', '/how-it-works', '/privacy', '/terms', ...pages.map(({ path }) => path)]
  for (const path of all) {
    await page.goto(path)
    await expect(page.locator('meta[name="description"]')).toHaveCount(1)
    await expect(page.locator('h1')).toHaveCount(1)
    seen.push(
      `title: ${await page.title()}`,
      `description: ${await page.locator('meta[name="description"]').getAttribute('content')}`,
      `h1: ${await page.locator('h1').textContent()}`,
    )
  }
  expect(seen.filter((value, index) => seen.indexOf(value) !== index)).toEqual([])
})

test('every link between the text pages works', async ({ request }) => {
  const links = new Set<string>()
  for (const path of ['/how-it-works', ...pages.map(({ path }) => path)]) {
    const html = await (await request.get(path)).text()
    for (const [, href] of html.matchAll(/<a [^>]*href="(\/[^"]*)"/g)) links.add(href)
  }
  expect(links.size).toBeGreaterThan(pages.length)
  for (const href of links) {
    expect((await request.get(href, { maxRedirects: 0 })).status(), href).toBe(200)
  }
})

// If this fails, /send-text-from-phone-to-pc has to change together with the chat.
test('text pasted from another device arrives as the page says', async ({ page, request }) => {
  const html = await (await request.get('/send-text-from-phone-to-pc')).text()
  expect(html).toContain(`up to ${MAX_MESSAGE_LENGTH.toLocaleString('en')} characters`)
  expect(html).toContain('arrives as one line')

  const { roomId } = await (await request.post('/api/rooms')).json()
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto(`/room/${roomId}`)
  await expect(page.getByRole('button', { name: 'Send' })).toBeEnabled()
  await page.evaluate(() => navigator.clipboard.writeText('first line\nsecond line'))
  await page.getByLabel('Message', { exact: true }).press('ControlOrMeta+V')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('log')).toContainText('first line second line')
})
