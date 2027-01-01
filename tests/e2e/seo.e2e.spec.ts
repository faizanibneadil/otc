import { test, expect, type APIRequestContext } from '@playwright/test'

// One IP address may create only 10 rooms a minute, so every test gets its own
test.use({
  // oxlint-disable-next-line no-empty-pattern -- Playwright needs the braces
  extraHTTPHeaders: async ({}, use) => {
    const byte = () => Math.floor(Math.random() * 256)
    await use({ 'CF-Connecting-IP': `10.${byte()}.${byte()}.${byte()}` })
  },
})

const SITE = 'https://otc.devslix.com'
const canonicalIn = (html: string) =>
  [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map(([, href]) => href)

const newRoom = async (request: APIRequestContext) =>
  (await (await request.post('/api/rooms')).json()).roomId as string

test('room pages ask search engines not to list them, before any script runs', async ({
  request,
}) => {
  // an open room, and one that never existed
  for (const roomId of [await newRoom(request), 'zzzzzzzzzz']) {
    const html = await (await request.get(`/room/${roomId}`)).text()
    expect(html).toMatch(/<meta name="robots" content="noindex"/)
  }
})

test('the home page may be listed', async ({ request }) => {
  const response = await request.get('/')
  expect(await response.text()).not.toContain('noindex')
  expect(response.headers()['x-robots-tag']).toBeUndefined()
})

test('robots.txt blocks the API only, so crawlers can see the noindex of rooms', async ({
  request,
}) => {
  const response = await request.get('/robots.txt')
  expect(response.status()).toBe(200)
  const lines = (await response.text()).split('\n').map((line) => line.trim())
  expect(lines.filter((line) => /^(user-agent|disallow):/i.test(line))).toEqual([
    'User-agent: *',
    'Disallow: /api/',
  ])
  expect(lines).toContain(`Sitemap: ${SITE}/sitemap.xml`)
})

test('the sitemap lists every page at its final address, and no rooms', async ({ request }) => {
  const isDevServer = (await request.get('/@vite/client')).ok()
  test.skip(isDevServer, 'sitemap.xml is only made by the production build')

  await newRoom(request)
  const response = await request.get('/sitemap.xml')
  expect(response.status()).toBe(200)
  const urls = [...(await response.text()).matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, url]) => url)
  expect(urls.toSorted()).toEqual(
    [
      '/',
      '/anonymous-chat-room',
      '/chat-without-phone-number',
      '/disappearing-messages',
      '/group-chat-without-app',
      '/how-it-works',
      '/privacy',
      '/send-text-from-phone-to-pc',
      '/terms',
    ].map((path) => SITE + path),
  )

  for (const url of urls) {
    expect(url.startsWith(`${SITE}/`)).toBe(true)
    expect(url).not.toMatch(/\/(room|api)\//)
    const page = await request.get(url.slice(SITE.length), { maxRedirects: 0 })
    expect(page.status()).toBe(200)
    expect(canonicalIn(await page.text())).toEqual([url])
  }
})

test('each page has one canonical link to its own address, without the query', async ({
  request,
}) => {
  for (const path of ['/', `/room/${await newRoom(request)}`]) {
    const html = await (await request.get(`${path}?utm_source=whatsapp`)).text()
    expect(canonicalIn(html)).toEqual([SITE + path])
  }
})

test('the canonical link and noindex follow the page when it changes', async ({ page }) => {
  const canonical = page.locator('link[rel="canonical"]')
  const robots = page.locator('meta[name="robots"]')
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Create a new room' }).click()
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page).toHaveURL(/\/room\//)
  await expect(canonical).toHaveAttribute('href', SITE + new URL(page.url()).pathname)
  await expect(robots).toHaveAttribute('content', 'noindex')

  await page.getByRole('banner').getByRole('link', { name: 'OTC' }).click()
  await expect(canonical).toHaveAttribute('href', `${SITE}/`)
  await expect(robots).toHaveCount(0)
})

test('the home page has its search title and names the site in structured data', async ({
  page,
}) => {
  await page.goto('/')
  const title = 'Temporary Chat Rooms, No Sign-Up | OTC One Time Chat'
  await expect(page).toHaveTitle(title)
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title)

  const data = page.locator('script[type="application/ld+json"]')
  await expect(data).toHaveCount(1)
  expect(JSON.parse((await data.textContent())!)).toMatchObject({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'One Time Chat',
    url: `${SITE}/`,
  })
})

test('a shared home or room link shows the preview image', async ({ page, request }) => {
  for (const path of ['/', `/room/${await newRoom(request)}`]) {
    await page.goto(path)
    const meta = (name: string) =>
      page.locator(`meta[property="og:${name}"]`).getAttribute('content')
    expect(await meta('image')).toBe(`${SITE}/og.png`)

    const image = await request.get('/og.png')
    expect(image.status()).toBe(200)
    expect(image.headers()['content-type']).toBe('image/png')
    // a PNG's width and height are at bytes 16 and 20
    const png = await image.body()
    expect(String(png.readUInt32BE(16))).toBe(await meta('image:width'))
    expect(String(png.readUInt32BE(20))).toBe(await meta('image:height'))
  }
})
