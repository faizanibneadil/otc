import { test, expect } from '@playwright/test'

// The operator's name, country and email in src/lib/operator.ts are still placeholders,
// so nothing here depends on them.

const pages = [
  {
    path: '/terms',
    link: 'Terms',
    title: 'Terms and Conditions',
    sections: ['What is not allowed', 'Your messages', 'No guarantees'],
    other: { link: 'Privacy Policy', path: '/privacy' },
  },
  {
    path: '/privacy',
    link: 'Privacy',
    title: 'Privacy Policy',
    sections: ['What you write in a room', 'What is stored in your browser', 'Advertising'],
    other: { link: 'Terms and Conditions', path: '/terms' },
  },
]

for (const { path, link, title, sections, other } of pages) {
  test.describe(path, () => {
    test('is complete in the server HTML', async ({ request }) => {
      const response = await request.get(path)
      expect(response.status()).toBe(200)
      const html = await response.text()
      for (const text of [`<title>${title} | OTC</title>`, 'Last updated:', ...sections]) {
        expect(html).toContain(text)
      }
    })

    test('has its own description, one main heading and no errors', async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))

      const description = page.locator('meta[name="description"]')
      await page.goto('/')
      const homeDescription = await description.getAttribute('content')
      await page.goto(path, { waitUntil: 'networkidle' })
      await expect(description).toHaveCount(1)
      await expect(description).not.toHaveAttribute('content', homeDescription!)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
      expect(errors).toEqual([])
    })

    test('opens at the top from the home page footer, and the logo leads back', async ({
      page,
    }) => {
      await page.goto('/', { waitUntil: 'networkidle' })
      await page.getByRole('contentinfo').getByRole('link', { name: link }).click()
      await expect(page).toHaveURL(path)
      await expect(page).toHaveTitle(`${title} | OTC`)
      await expect(page.getByRole('heading', { level: 1 })).toBeInViewport()

      await page.getByRole('banner').getByRole('link', { name: 'OTC' }).click()
      await expect(page).toHaveURL('/')
    })

    test(`links to ${other.path} from its text`, async ({ page }) => {
      await page.goto(path, { waitUntil: 'networkidle' })
      await page.getByRole('main').getByRole('link', { name: other.link }).click()
      await expect(page).toHaveURL(other.path)
      await expect(page).toHaveTitle(`${other.link} | OTC`)
    })

    for (const width of [320, 390, 768, 1280]) {
      test(`no sideways scroll at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 })
        await page.goto(path)
        await expect(page.locator('h1')).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        )
      })
    }
  })
}

for (const [name, title] of [
  ['Terms', 'Terms and Conditions'],
  ['Privacy Policy', 'Privacy Policy'],
]) {
  test(`${name} opens from a room on a phone without leaving the chat`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    const { roomId } = await (await request.post('/api/rooms')).json()
    await page.goto(`/room/${roomId}`)
    await expect(page.getByText('1 person')).toBeAttached()
    await page.getByLabel('Message', { exact: true }).fill('half a message')

    const link = page.getByRole('main').getByRole('link', { name })
    await expect(link).toBeInViewport({ ratio: 1 })
    const opened = page.waitForEvent('popup')
    await link.click()
    await expect(await opened).toHaveTitle(`${title} | OTC`)
    await expect(page).toHaveURL(`/room/${roomId}`)
    await expect(page.getByLabel('Message', { exact: true })).toHaveValue('half a message')
  })

  test(`${name} opens from a closed room`, async ({ page }) => {
    await page.goto('/room/zzzzzzzzzz')
    await expect(page.getByRole('heading', { name: 'This room is closed' })).toBeVisible()
    const opened = page.waitForEvent('popup')
    await page.getByRole('main').getByRole('link', { name }).click()
    await expect(await opened).toHaveTitle(`${title} | OTC`)
  })
}

// If this fails, the Privacy Policy has to change together with the code.
test('the browser stores only the room key and scroll positions', async ({
  page,
  request,
  baseURL,
}) => {
  const thirdParty: string[] = []
  page.on('request', (sent) => {
    const { protocol, origin } = new URL(sent.url())
    if (protocol.startsWith('http') && origin !== baseURL) thirdParty.push(sent.url())
  })
  const stored = () =>
    page.evaluate(() =>
      [...Object.keys(localStorage), ...Object.keys(sessionStorage)]
        // TanStack Router's scroll positions
        .filter((name) => !name.startsWith('tsr-scroll-restoration')),
    )

  for (const path of ['/', '/terms', '/privacy']) {
    await page.goto(path, { waitUntil: 'networkidle' })
    expect(await stored()).toEqual([])
  }

  const { roomId } = await (await request.post('/api/rooms')).json()
  await page.goto(`/room/${roomId}`)
  await expect(page.getByText('1 person')).toBeVisible()
  // the random key that lets the room recognise your own messages
  expect(await stored()).toEqual([expect.stringContaining(roomId)])
  expect(await page.context().cookies()).toEqual([])
  expect(thirdParty).toEqual([])
})
