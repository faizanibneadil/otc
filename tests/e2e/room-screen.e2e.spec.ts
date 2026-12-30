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
