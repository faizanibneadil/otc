import { test, expect } from '@playwright/test'

test('homepage hydrates without errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))

  await page.goto('/')
  await expect(page).toHaveTitle('OTC — One Time Chat')
  await expect(page.locator('h1')).toHaveText('Start a chat that disappears')
  // the demo timer only ticks after hydration
  await expect(page.getByText('9:45')).toBeVisible()
  expect(errors).toEqual([])
})

test('homepage content is in the server HTML', async ({ request }) => {
  const response = await request.get('/')
  expect(await response.text()).toContain('Start a chat that disappears')
})

test('unknown paths return a 404 page', async ({ page }) => {
  const response = await page.goto('/missing')
  expect(response?.status()).toBe(404)
  await expect(page.getByRole('link', { name: 'Go home' })).toBeVisible()
})
