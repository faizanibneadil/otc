import { test, expect } from '@playwright/test'

test.describe('Worker routing', () => {
  for (const method of ['POST', 'PUT', 'DELETE']) {
    test(`${method} to an unknown API route gets the Worker's JSON 404`, async ({ request }) => {
      const response = await request.fetch('/api/rooms', { method, data: { any: 'body' } })
      expect(response.status()).toBe(404)
      expect(await response.json()).toEqual({ error: 'Not found' })
    })
  }

  // Navigations are what the single-page-app fallback answers, so /api/* must win over it
  test('opening an API URL in the browser does not serve the app', async ({ page }) => {
    const response = await page.goto('/api/a/nested/path?x=1')
    expect(response?.status()).toBe(404)
    expect(response?.headers()['content-type']).toContain('application/json')
  })

  for (const path of ['/chat/abc-123?from=share', '/admin', '/apiary']) {
    test(`${path} serves the app with status 200`, async ({ page }) => {
      const response = await page.goto(path)
      expect(response?.status()).toBe(200)
      await expect(page.locator('h1')).toBeVisible()
    })
  }

  test('reloading a deep link keeps its URL', async ({ page }) => {
    await page.goto('/chat/abc-123')
    await page.reload()
    await expect(page).toHaveURL('/chat/abc-123')
    await expect(page.locator('h1')).toBeVisible()
  })
})

test.describe('App shell', () => {
  test('a deep link loads without errors or third-party requests', async ({ page, baseURL }) => {
    const problems: string[] = []
    page.on('pageerror', (error) => problems.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text())
    })
    page.on('response', (response) => {
      if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`)
    })
    page.on('request', (request) => {
      const { protocol, origin } = new URL(request.url())
      if (protocol.startsWith('http') && origin !== baseURL) problems.push(request.url())
    })

    await page.goto('/chat/abc-123', { waitUntil: 'networkidle' })
    await expect(page.locator('h1')).toBeVisible()
    expect(problems).toEqual([])
  })

  test('theme styles and the self-hosted font are applied', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('h1')).toHaveCSS('font-family', /Inter Variable/)
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.fonts].some((f) => f.family.includes('Inter Variable') && f.status === 'loaded'),
        ),
      )
      .toBe(true)
  })

  test('the logo leads home from a deep link', async ({ page }) => {
    await page.goto('/chat/abc-123')
    await page.getByRole('banner').getByRole('link', { name: 'OTC' }).click()
    await expect(page).toHaveURL('/')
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

  for (const width of [320, 390, 768, 1280]) {
    test(`no sideways scroll at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/')
      await expect(page.locator('h1')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    })
  }
})
