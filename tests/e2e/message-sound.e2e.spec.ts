import { type Browser, expect, type Page, test } from '@playwright/test'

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

const input = (page: Page) => page.getByLabel('Message', { exact: true })

const soundCounts = new WeakMap<Page, number>()
const sounds = (page: Page) => soundCounts.get(page)

/**
 * Counts the sounds that the page really plays. Through the console, because every Playwright call
 * that looks into the page counts as a tap to the browser, which would allow sound.
 */
async function countSounds(page: Page) {
  soundCounts.set(page, 0)
  page.on('console', (message) => {
    if (message.text() === 'first note') soundCounts.set(page, soundCounts.get(page)! + 1)
  })
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (when) {
      if (this.context.state === 'running' && this.frequency.value === 880) {
        console.log('first note')
      }
      start.call(this, when)
    }
  })
}

async function createRoom(page: Page) {
  await countSounds(page)
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByRole('link', { name: 'Create a new room' }).first().click()
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByText('1 person')).toBeVisible()
}

/** A separate browser profile that opens the room's link and has not touched the page yet. */
async function openLink(browser: Browser, url: string) {
  const page = await (await browser.newContext()).newPage()
  await countSounds(page)
  await page.goto(url)
  await expect(page.getByRole('button', { name: 'Send' })).toBeEnabled()
  return page
}

async function say(from: Page, to: Page, text: string) {
  await input(from).fill(text)
  await input(from).press('Enter')
  await expect(to.getByText(text)).toBeVisible()
}

test("someone else's message plays a sound, your own does not", async ({ page, browser }) => {
  await createRoom(page)
  const friend = await openLink(browser, page.url())

  await say(friend, page, 'Hello')
  await expect.poll(() => sounds(page)).toBe(1)
  expect(sounds(friend)).toBe(0)
})

test('messages that arrive together share one sound', async ({ page, browser }) => {
  await createRoom(page)
  const friend = await openLink(browser, page.url())

  await say(friend, page, 'One')
  await say(friend, page, 'Two')
  await expect.poll(() => sounds(page)).toBe(1)
  await page.waitForTimeout(1000)
  await say(friend, page, 'Three')
  await expect.poll(() => sounds(page)).toBe(2)
})

test('the history is silent, and so are messages from before the first tap', async ({
  page,
  browser,
}) => {
  await createRoom(page)
  await say(page, page, 'Old message')
  const friend = await (await browser.newContext()).newPage()
  await countSounds(friend)
  await friend.goto(page.url())
  await expect(page.getByText('2 people')).toBeVisible()

  await say(page, page, 'Before the tap')
  await page.waitForTimeout(1100)
  await friend.mouse.click(300, 300)
  await page.waitForTimeout(300)
  expect(sounds(friend)).toBe(0)

  await say(page, friend, 'After the tap')
  await expect.poll(() => sounds(friend)).toBe(1)
})

test('messages missed while offline play one sound after reconnecting', async ({
  page,
  browser,
}) => {
  let dropped = false
  let drop = () => {}
  await page.routeWebSocket(/\/api\/rooms\//, (socket) => {
    if (dropped) return void socket.close()
    socket.connectToServer()
    drop = () => void socket.close()
  })
  await createRoom(page)
  const friend = await openLink(browser, page.url())

  dropped = true
  drop()
  await expect(page.getByText('Connection lost. Reconnecting…')).toBeVisible()
  await say(friend, friend, 'Missed one')
  await say(friend, friend, 'Missed two')
  expect(sounds(page)).toBe(0)

  dropped = false
  await expect(page.getByText('Missed two')).toBeVisible({ timeout: 15_000 })
  await expect.poll(() => sounds(page)).toBe(1)
})

test('a voice message plays the sound, and recording one keeps it quiet', async ({
  page,
  browser,
}) => {
  await createRoom(page)
  const friend = await openLink(browser, page.url())

  // A tap on the microphone goes on recording without holding
  await page.getByRole('button', { name: 'Record voice message' }).click()
  await expect(page.getByRole('button', { name: 'Delete voice message' })).toBeVisible()
  await say(friend, page, 'While recording')
  await page.waitForTimeout(1100)
  expect(sounds(page)).toBe(0)

  await page.getByRole('button', { name: 'Send' }).click()
  await expect(friend.getByRole('button', { name: 'Play voice message' })).toBeVisible()
  await expect.poll(() => sounds(friend)).toBe(1)
  expect(sounds(page)).toBe(0)

  await say(friend, page, 'After recording')
  await expect.poll(() => sounds(page)).toBe(1)
})
