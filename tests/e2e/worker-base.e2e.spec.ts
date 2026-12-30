import { test, expect } from '@playwright/test'

test.describe('unknown paths', () => {
  for (const method of ['GET', 'POST']) {
    test(`${method} to an unknown API path is a 404`, async ({ request }) => {
      const response = await request.fetch('/api/missing', { method })
      expect(response.status()).toBe(404)
    })
  }

  test('a nested path with a query gets the 404 page in the server HTML', async ({ request }) => {
    const response = await request.get('/missing/nested?x=1')
    expect(response.status()).toBe(404)
    expect(await response.text()).toContain('Page not found')
  })

  test('Go home opens the homepage without a full reload', async ({ page }) => {
    await page.goto('/missing', { waitUntil: 'networkidle' })
    let documentLoads = 0
    page.on('request', (request) => {
      if (request.isNavigationRequest()) documentLoads++
    })
    await page.getByRole('link', { name: 'Go home' }).click()
    await expect(page).toHaveURL('/')
    await expect(page.locator('h1')).toHaveText('Start a chat that disappears')
    expect(documentLoads).toBe(0)
  })
})

test.describe('app shell', () => {
  test('loads without failed or third-party requests', async ({ page, baseURL }) => {
    const problems: string[] = []
    page.on('response', (response) => {
      if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`)
    })
    page.on('request', (request) => {
      const { protocol, origin } = new URL(request.url())
      if (protocol.startsWith('http') && origin !== baseURL) problems.push(request.url())
    })

    await page.goto('/', { waitUntil: 'networkidle' })
    expect(problems).toEqual([])
  })

  test('has a description, language and working favicon', async ({ page, request }) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /\S/)
    const icon = await request.get((await page.locator('link[rel="icon"]').getAttribute('href'))!)
    expect(icon.status()).toBe(200)
    expect(icon.headers()['content-type']).toContain('image/svg+xml')
  })

  test('header, main and footer are separate landmarks', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('banner').getByRole('link', { name: 'OTC' })).toHaveAttribute('href', '/')
    await expect(page.getByRole('main')).toHaveCount(1)
    await expect(page.getByRole('contentinfo')).toBeVisible()
  })

  test('the self-hosted font loads and is applied', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('body')).toHaveCSS('font-family', /Inter Variable/)
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.fonts].some((f) => f.family.includes('Inter Variable') && f.status === 'loaded'),
        ),
      )
      .toBe(true)
  })

  for (const [name, id] of [
    ['Features', 'features'],
    ['Use Cases', 'use-cases'],
  ]) {
    test(`the ${name} link jumps to its section`, async ({ page }) => {
      await page.goto('/')
      await page.getByRole('navigation').getByRole('link', { name }).click()
      await expect(page.locator(`#${id}`)).toBeInViewport()
    })
  }

  for (const width of [320, 390, 768, 1024, 1280, 1920]) {
    test(`no sideways scroll at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      for (const path of ['/', '/missing']) {
        await page.goto(path)
        await expect(page.locator('h1')).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      }
    })
  }
})
