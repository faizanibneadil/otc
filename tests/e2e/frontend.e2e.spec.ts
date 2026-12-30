import { test, expect } from '@playwright/test'

test('homepage renders', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle('OTC — One Time Chat')
  await expect(page.locator('h1')).toHaveText('Start a chat that disappears')
})

test('deep links serve the app', async ({ page }) => {
  await page.goto('/chat/some-room')
  await expect(page.locator('h1')).toBeVisible()
})

test('unknown API routes return JSON 404 from the Worker', async ({ request }) => {
  const response = await request.get('/api/missing')
  expect(response.status()).toBe(404)
  expect(await response.json()).toEqual({ error: 'Not found' })
})
