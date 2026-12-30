import { expect, test } from '@playwright/test'

test('two people chat in a room, and own messages stay own after a refresh', async ({
  page,
  browser,
}) => {
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Create a new room' }).first().click()
  await expect(page.getByText('1 person')).toBeVisible()

  const friend = await (await browser.newContext()).newPage()
  await friend.goto(page.url())
  await expect(page.getByText('2 people')).toBeVisible()

  await page.getByLabel('Message', { exact: true }).fill('hello')
  await page.getByLabel('Message', { exact: true }).press('Enter')
  await expect(friend.getByRole('log')).toHaveText(/^Guest [0-9A-F]{4}hello$/)

  await page.reload()
  await expect(page.getByRole('log')).toHaveText('Youhello')
})

test('a room that is still open stays open when the time shown has run out', async ({ page }) => {
  await page.clock.install()
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Create a new room' }).first().click()
  await expect(page.getByText('1 person')).toBeVisible()

  // Like a phone that was locked and missed the messages that kept the room open
  const rejoined = page.waitForEvent('websocket')
  await page.clock.fastForward('06:00')
  await rejoined
  await expect(page.getByText(/Closes in (4:5|5:0)/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Send' })).toBeEnabled()
})
