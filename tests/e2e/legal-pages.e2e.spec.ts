import { test, expect } from '@playwright/test'

// One IP address may create only 10 rooms a minute, so every test gets its own
test.use({
  // oxlint-disable-next-line no-empty-pattern -- Playwright needs the braces
  extraHTTPHeaders: async ({}, use) => {
    const byte = () => Math.floor(Math.random() * 256)
    await use({ 'CF-Connecting-IP': `10.${byte()}.${byte()}.${byte()}` })
  },
})

// The pages that share the LegalPage layout
const pages = [
  {
    path: '/terms',
    link: 'Terms',
    title: 'Terms and Conditions | OTC',
    heading: 'Terms and Conditions',
    texts: ['Last updated:', 'What is not allowed', 'Your messages', 'No guarantees'],
    other: { link: 'Privacy Policy', path: '/privacy' },
  },
  {
    path: '/privacy',
    link: 'Privacy',
    title: 'Privacy Policy | OTC',
    heading: 'Privacy Policy',
    texts: [
      'Last updated:',
      'What you write in a room',
      'What is stored in your browser',
      'Advertising',
    ],
    other: { link: 'Terms and Conditions', path: '/terms' },
  },
  {
    path: '/how-it-works',
    link: 'How it works',
    title: 'How Temporary Chat Rooms Work | OTC',
    heading: 'How it works',
    texts: ['How to start a temporary chat', 'Who can read a room?', 'Does it cost anything?'],
    other: { link: 'Privacy Policy', path: '/privacy' },
  },
]

for (const { path, link, title, heading, texts, other } of pages) {
  test.describe(path, () => {
    test('is complete in the server HTML', async ({ request }) => {
      const response = await request.get(path)
      expect(response.status()).toBe(200)
      const html = await response.text()
      for (const text of [`<title>${title}</title>`, ...texts]) {
        expect(html).toContain(text)
      }
      // an operator detail that nobody filled in, like [CONTACT EMAIL]
      expect(html).not.toMatch(/\[[A-Z ]+\]/)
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
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
      expect(errors).toEqual([])
    })

    test('opens at the top from the home page footer, and the logo leads back', async ({
      page,
    }) => {
      await page.goto('/', { waitUntil: 'networkidle' })
      await page.getByRole('contentinfo').getByRole('link', { name: link }).click()
      await expect(page).toHaveURL(path)
      await expect(page).toHaveTitle(title)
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

test('How it works leads to the place to create a room, and shows no date', async ({ page }) => {
  await page.goto('/how-it-works', { waitUntil: 'networkidle' })
  await expect(page.getByText('Last updated')).toHaveCount(0)
  await page.getByRole('main').getByRole('link', { name: 'Create or join a room' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('button', { name: 'Create a new room' })).toBeInViewport({ ratio: 1 })
})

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
