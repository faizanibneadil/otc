import { type Browser, expect, type Page, test } from '@playwright/test'

// Chromium's fake microphone beeps once a second
test.use({
  permissions: ['microphone'],
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
})

// One IP address may create only 10 rooms a minute, so every test gets its own
test.beforeEach(async ({ context }) => {
  const byte = () => Math.floor(Math.random() * 256)
  await context.setExtraHTTPHeaders({ 'CF-Connecting-IP': `10.${byte()}.${byte()}.${byte()}` })
})

const mic = (page: Page) => page.getByRole('button', { name: 'Record voice message' })
const sendButton = (page: Page) => page.getByRole('button', { name: 'Send' })
const deleteButton = (page: Page) => page.getByRole('button', { name: 'Delete voice message' })
const playButton = (page: Page) => page.getByRole('button', { name: 'Play voice message' })
const notice = (page: Page) => page.getByRole('status')

async function openRoom(page: Page) {
  const { roomId } = await (await page.request.post('/api/rooms')).json()
  await page.goto(`/room/${roomId}`)
  await expect(mic(page)).toBeEnabled()
}

async function joinSameRoom(browser: Browser, page: Page) {
  const friend = await (await browser.newContext()).newPage()
  await friend.goto(page.url())
  await expect(mic(friend)).toBeEnabled()
  return friend
}

/** Presses the microphone button and keeps holding it. Returns where the mouse is. */
async function hold(page: Page) {
  const box = (await mic(page).boundingBox())!
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await page.mouse.move(point.x, point.y)
  await page.mouse.down()
  await expect(notice(page)).toHaveText('Release to send, slide up to lock')
  return point
}

test('hold, release, and the other person can play it', async ({ page, browser }) => {
  await openRoom(page)
  const friend = await joinSameRoom(browser, page)
  await hold(page)
  await page.waitForTimeout(2200)
  await page.mouse.up()

  for (const person of [page, friend]) await expect(playButton(person)).toBeVisible()
  await expect(friend.getByRole('log')).toContainText('0:02')
  // Everything is in the middle of the bubble
  for (const person of [page, friend]) {
    const middles = await playButton(person).evaluate((button) => {
      const bubble = button.closest('[dir="auto"]')!
      return [
        bubble,
        button,
        bubble.querySelector('input')!,
        bubble.querySelector('.size-11')!,
      ].map((element) => {
        const { top, height } = element.getBoundingClientRect()
        return top + height / 2
      })
    })
    expect(Math.max(...middles) - Math.min(...middles)).toBeLessThan(1)
  }

  // The fake microphone beeps, so a measured wave has both high and low bars
  const heights = () =>
    friend
      .getByRole('log')
      .locator('[style*="height"]')
      .evaluateAll((bars) => bars.map((bar) => bar.clientHeight))
  await expect.poll(async () => Math.max(...(await heights()))).toBeGreaterThan(15)
  expect(Math.min(...(await heights()))).toBeLessThan(6)
  await playButton(friend).click()
  await expect(friend.getByRole('button', { name: 'Pause voice message' })).toBeVisible()
  const position = friend.getByLabel('Position in the voice message')
  await expect.poll(async () => Number(await position.inputValue())).toBeGreaterThan(1)
  await friend.getByRole('button', { name: 'Playback speed: 1' }).click()
  await expect(friend.getByRole('button', { name: 'Playback speed: 1.5' })).toBeVisible()
  expect(
    await friend.locator('audio').evaluate((audio: HTMLAudioElement) => audio.playbackRate),
  ).toBe(1.5)
  // Back to the start once it has played
  await expect(playButton(friend)).toBeVisible()
  await expect(position).toHaveValue('0')

  await friend.reload()
  await expect(friend.getByRole('log')).toContainText('Voice message. It was not saved')
  await expect(playButton(friend)).toHaveCount(0)
})

test('slide left cancels', async ({ page }) => {
  await openRoom(page)
  const { x, y } = await hold(page)
  await page.waitForTimeout(600)
  await page.mouse.move(x - 120, y, { steps: 5 })
  await expect(notice(page)).toHaveText(/^You are/)
  await page.mouse.up()
  await page.waitForTimeout(500)
  await expect(notice(page)).toHaveText(/^You are/)
  await expect(playButton(page)).toHaveCount(0)
})

test('slide up locks, then it can be deleted or sent', async ({ page }) => {
  await openRoom(page)
  for (const button of [deleteButton, sendButton]) {
    const { x, y } = await hold(page)
    await page.mouse.move(x, y - 90, { steps: 5 })
    await page.mouse.up()
    await expect(notice(page)).toHaveText('Recording. Press send when you are done.')
    await expect(playButton(page)).toHaveCount(0)
    await page.waitForTimeout(600)
    await button(page).click()
    await expect(notice(page)).toHaveText(/^You are/)
  }
  await expect(playButton(page)).toHaveCount(1)
})

test('works with only a keyboard, and keeps the typed text', async ({ page }) => {
  await openRoom(page)
  await page.getByLabel('Message', { exact: true }).fill('half a message')
  await mic(page).focus()
  await page.keyboard.press('Enter')
  await expect(notice(page)).toHaveText('Recording. Press send when you are done.')
  await page.waitForTimeout(600)
  await page.keyboard.press('Enter')
  await expect(playButton(page)).toBeVisible()
  await expect(page.getByLabel('Message', { exact: true })).toHaveValue('half a message')
})

test('a recording survives a lost connection, and a received one a reconnect', async ({ page }) => {
  let drop = () => {}
  let offline = false
  await page.routeWebSocket(/\/api\/rooms\//, (socket) => {
    if (offline) return void socket.close({ code: 1012 })
    socket.connectToServer()
    drop = () => void socket.close({ code: 1012 })
  })
  await openRoom(page)
  await mic(page).click()
  await page.waitForTimeout(600)
  await sendButton(page).click()
  await expect(playButton(page)).toHaveCount(1)

  await mic(page).click()
  await page.waitForTimeout(600)
  offline = true
  drop()
  await sendButton(page).click()
  await expect(deleteButton(page)).toBeVisible()
  await expect(sendButton(page)).toBeDisabled()
  await expect(playButton(page)).toHaveCount(1)

  offline = false
  await expect(notice(page)).toHaveText('Your voice message is not sent yet.', { timeout: 15_000 })
  await expect(playButton(page)).toHaveCount(1)
  await sendButton(page).click()
  await expect(playButton(page)).toHaveCount(2)
})

test('says so when the microphone is not allowed', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('', 'NotAllowedError'))
  })
  await openRoom(page)
  await mic(page).click()
  await expect(notice(page)).toContainText('Cannot use the microphone.')
})

// Chrome on Windows says that it can record AAC, and then records nothing at a low bitrate
test('records Opus even if the browser also offers AAC', async ({ page }) => {
  await page.addInitScript(() => void (MediaRecorder.isTypeSupported = () => true))
  await openRoom(page)
  await mic(page).click()
  await page.waitForTimeout(600)
  await sendButton(page).click()
  await expect(playButton(page)).toBeVisible()
})

test('an empty recording is not blamed on the microphone', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(MediaRecorder.prototype, 'ondataavailable', { set() {} })
  })
  await openRoom(page)
  await mic(page).click()
  await page.waitForTimeout(600)
  await sendButton(page).click()
  await expect(notice(page)).toHaveText('The recording did not work. Try again.')
})
