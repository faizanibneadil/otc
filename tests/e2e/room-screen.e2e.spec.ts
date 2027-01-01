import { type Browser, expect, type Locator, type Page, test } from '@playwright/test'

// One IP address may create only 10 rooms a minute, so every test gets its own
test.beforeEach(async ({ context }) => {
  const byte = () => Math.floor(Math.random() * 256)
  await context.setExtraHTTPHeaders({ 'CF-Connecting-IP': `10.${byte()}.${byte()}.${byte()}` })
})

const input = (page: Page) => page.getByLabel('Message', { exact: true })
const sendButton = (page: Page) => page.getByRole('button', { name: 'Send' })
const chat = (page: Page) => page.getByRole('log')
/** The line above the message box: the person's own name, unless there is something to report. */
const notice = (page: Page) => page.getByRole('status')

/** The random name this person sees for themselves. */
async function ownName(page: Page) {
  await expect(notice(page)).toHaveText(/^You are [A-Z][a-z]+ [A-Z][a-z]+$/)
  return (await notice(page).innerText()).replace('You are ', '')
}

/** Creates a room from the landing page. Returns its ID once the chat is open. */
async function createRoom(page: Page) {
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByRole('link', { name: 'Create a new room' }).first().click()
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByText('1 person')).toBeVisible()
  return new URL(page.url()).pathname.replace('/room/', '')
}

/** A separate browser profile that joins from the landing page. `typed` is a room ID or link. */
async function joinRoom(browser: Browser, typed: string) {
  const page = await (await browser.newContext()).newPage()
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByLabel('Room name').first().fill(typed)
  await page.getByRole('button', { name: 'Join room' }).first().click()
  await expect(sendButton(page)).toBeEnabled()
  return page
}

/** What a person sees right behind an element: the doodles, or a plain solid colour. */
const behind = (locator: Locator) =>
  locator.evaluate((start) => {
    for (let element: Element | null = start; element; element = element.parentElement) {
      const { backgroundImage, backgroundColor } = getComputedStyle(element)
      if (backgroundImage.includes('/doodles.svg')) return 'doodles'
      // See-through colours are written as rgba(…) or with a slash
      if (!/^rgba|\//.test(backgroundColor)) return 'plain'
    }
    return 'nothing'
  })

/** The lowest contrast between a text in this element and the solid colour behind that text. */
const lowestContrast = (locator: Locator) =>
  locator.evaluate((root) => {
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    const luminance = (color: string) => {
      context.fillStyle = color
      context.fillRect(0, 0, 1, 1)
      const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((byte) => {
        const value = byte / 255
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }

    const contrasts: number[] = []
    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    while (texts.nextNode()) {
      if (!texts.currentNode.nodeValue?.trim()) continue
      const element = texts.currentNode.parentElement!
      let solid = element
      while (/^rgba|\//.test(getComputedStyle(solid).backgroundColor)) solid = solid.parentElement!
      const [dark, light] = [
        luminance(getComputedStyle(element).color),
        luminance(getComputedStyle(solid).backgroundColor),
      ].sort((a, b) => a - b)
      contrasts.push((light + 0.05) / (dark + 0.05))
    }
    return Math.min(...contrasts)
  })

test('two people chat in a room, and own messages stay own after a refresh', async ({
  page,
  browser,
}) => {
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByRole('link', { name: 'Create a new room' }).first().click()
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByText('1 person')).toBeVisible()

  const friend = await (await browser.newContext()).newPage()
  await friend.goto(page.url())
  await expect(page.getByText('2 people')).toBeVisible()

  await page.getByLabel('Message', { exact: true }).fill('hello')
  await page.getByLabel('Message', { exact: true }).press('Enter')
  await expect(friend.getByRole('log')).toHaveText(/^[A-Z][a-z]+ [A-Z][a-z]+hello$/)

  await page.reload()
  await expect(page.getByRole('log')).toHaveText('Youhello')
})

test('three browsers create, join by ID and by link, and chat', async ({ page, browser }) => {
  const roomId = await createRoom(page)
  const byId = await joinRoom(browser, roomId)
  const byLink = await joinRoom(browser, page.url())
  const everyone = [page, byId, byLink]
  for (const person of everyone) {
    await expect(person).toHaveURL(`/room/${roomId}`)
    await expect(person.getByText('3 people')).toBeVisible()
  }

  await input(page).fill('sent with the button')
  await sendButton(page).click()
  await expect(input(page)).toHaveValue('')
  await expect(chat(byId)).toContainText('sent with the button')
  await input(byId).fill('sent with Enter')
  await input(byId).press('Enter')
  await expect(input(byId)).toHaveValue('')

  const guest = '[A-Z][a-z]+ [A-Z][a-z]+'
  const first = 'sent with the button'
  const second = 'sent with Enter'
  await expect(chat(page)).toHaveText(new RegExp(`^You${first}${guest}${second}$`))
  await expect(chat(byId)).toHaveText(new RegExp(`^${guest}${first}You${second}$`))
  await expect(chat(byLink)).toHaveText(new RegExp(`^${guest}${first}${guest}${second}$`))

  await byLink.context().close()
  for (const person of [page, byId]) await expect(person.getByText('2 people')).toBeVisible()
})

for (const [arrival, arrive] of [
  ['creating a room', async (page: Page) => void (await createRoom(page))],
  [
    'joining by ID',
    async (page: Page, roomId: string) => {
      await page.goto('/', { waitUntil: 'networkidle' })
      await page.getByLabel('Room name').first().fill(roomId)
      await page.getByRole('button', { name: 'Join room' }).first().click()
    },
  ],
  [
    'opening a room link',
    async (page: Page, roomId: string) => void (await page.goto(`/room/${roomId}`)),
  ],
  [
    'a refresh',
    async (page: Page, roomId: string) => {
      await page.goto(`/room/${roomId}`)
      await expect(sendButton(page)).toBeEnabled()
      await page.reload()
    },
  ],
] as const) {
  test(`after ${arrival}, typing works without a click`, async ({ page }) => {
    const { roomId } = await (await page.request.post('/api/rooms')).json()
    await arrive(page, roomId)
    await expect(sendButton(page)).toBeEnabled()
    await expect(input(page)).toBeFocused()
    await page.keyboard.type('no click')
    await page.keyboard.press('Enter')
    await expect(chat(page)).toHaveText('Youno click')
    // Ready for the next message
    await expect(input(page)).toBeFocused()
  })
}

test('the doodles are behind the messages and around the message box', async ({ page }) => {
  await createRoom(page)
  expect(await behind(chat(page))).toBe('doodles')
  expect(await behind(page.getByText('No messages yet.'))).toBe('plain')
  await input(page).fill('hello')
  await input(page).press('Enter')
  expect(await behind(page.getByText('hello', { exact: true }))).toBe('plain')
  expect(await behind(page.getByRole('status'))).toBe('doodles')
  expect(await behind(input(page))).toBe('plain')
})

test('the header has the colour of the Send button, and its text is readable', async ({ page }) => {
  await createRoom(page)
  const header = page.getByRole('banner')
  const red = await sendButton(page).evaluate((button) => getComputedStyle(button).backgroundColor)
  await expect(header).toHaveCSS('background-color', red)
  // Room ID, people count, countdown and Copy link. 4.5 is the WCAG AA minimum.
  expect(await lowestContrast(header)).toBeGreaterThanOrEqual(4.5)
})

test('everyone has their own name, and the others see that same name', async ({
  page,
  browser,
}) => {
  const roomId = await createRoom(page)
  const friend = await joinRoom(browser, roomId)
  const [name, friendName] = [await ownName(page), await ownName(friend)]
  expect(friendName).not.toBe(name)

  await input(page).fill('one')
  await input(page).press('Enter')
  await expect(chat(friend)).toHaveText(`${name}one`)
  await input(friend).fill('two')
  await input(friend).press('Enter')
  await expect(chat(page)).toHaveText(`Youone${friendName}two`)

  // Someone who joins later sees the names on the earlier messages too
  const late = await joinRoom(browser, roomId)
  await expect(chat(late)).toHaveText(`${name}one${friendName}two`)
  expect([name, friendName]).not.toContain(await ownName(late))
})

test('a refresh keeps the name, for the person and for the others', async ({ page, browser }) => {
  const friend = await joinRoom(browser, await createRoom(page))
  const [name, friendName] = [await ownName(page), await ownName(friend)]
  await input(friend).fill('before')
  await input(friend).press('Enter')
  await expect(chat(page)).toHaveText(`${friendName}before`)

  await friend.reload()
  await expect(notice(friend)).toHaveText(`You are ${friendName}`)
  await input(friend).fill('after')
  await input(friend).press('Enter')
  // One label for both messages: they are still from the same person
  await expect(chat(page)).toHaveText(`${friendName}beforeafter`)
  await expect(notice(page)).toHaveText(`You are ${name}`)
})

test('a blank message is not sent', async ({ page }) => {
  await createRoom(page)
  await input(page).fill('   ')
  await input(page).press('Enter')
  await sendButton(page).click()
  await input(page).fill('real')
  await input(page).press('Enter')
  await expect(chat(page)).toHaveText('Youreal')
})

test('a message over 2000 characters is explained and not sent', async ({ page }) => {
  await createRoom(page)
  const name = await ownName(page)
  await input(page).fill('x'.repeat(2001))
  await expect(notice(page)).toHaveText('Messages can have up to 2000 characters.')
  await expect(sendButton(page)).toBeDisabled()
  await input(page).press('Enter')
  await expect(input(page)).toHaveValue('x'.repeat(2001))

  await input(page).fill('x'.repeat(2000))
  await expect(notice(page)).toHaveText(`You are ${name}`)
  await input(page).press('Enter')
  await expect(chat(page)).toHaveText(`You${'x'.repeat(2000)}`)
})

test("a refresh keeps everyone's side of the chat and the people count", async ({
  page,
  browser,
}) => {
  const friend = await joinRoom(browser, await createRoom(page))
  await input(page).fill('mine')
  await input(page).press('Enter')
  await expect(chat(friend)).toContainText('mine')
  await input(friend).fill('theirs')
  await input(friend).press('Enter')
  await expect(chat(page)).toContainText('theirs')

  await page.reload()
  await expect(chat(page)).toHaveText(/^Youmine[A-Z][a-z]+ [A-Z][a-z]+theirs$/)
  await input(page).fill('still mine')
  await input(page).press('Enter')
  await expect(chat(page)).toHaveText(/theirsYoustill mine$/)
  for (const person of [page, friend]) await expect(person.getByText('2 people')).toBeVisible()
})

test('Copy link copies a link that opens the room', async ({ page, context, browser }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const roomId = await createRoom(page)
  // What a shared link can pick up on the way is left out of the copy
  await page.goto(`/room/${roomId}?utm_source=whatsapp`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Copy link' }).click()
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()

  const link = await page.evaluate(() => navigator.clipboard.readText())
  expect(link).toBe(`${new URL(page.url()).origin}/room/${roomId}`)
  const friend = await (await browser.newContext()).newPage()
  await friend.goto(link)
  await expect(page.getByText('2 people')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible()
})

test('Copy link says so when the browser refuses', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('refused'))
  })
  await createRoom(page)
  await page.getByRole('button', { name: 'Copy link' }).click()
  await expect(page.getByRole('button', { name: 'Copy failed' })).toBeVisible()
})

test('sending too fast gives the message back until the wait is over', async ({
  page,
  browser,
}) => {
  const friend = await joinRoom(browser, await createRoom(page))
  const [name, friendName] = [await ownName(page), await ownName(friend)]
  // The room allows 10 messages in 10 seconds
  for (let n = 1; n <= 11; n++) {
    await input(page).fill(`message ${n}.`)
    await input(page).press('Enter')
  }
  await expect(notice(page)).toHaveText(/^You're sending too fast\. Try again in \d+ sec\.$/)
  await expect(notice(friend)).toHaveText(`You are ${friendName}`)
  await expect(page.getByText('Try again in 7 sec.')).toBeVisible()
  await expect(input(page)).toHaveValue('message 11.')
  await expect(sendButton(page)).toBeDisabled()
  await input(page).press('Enter')
  await expect(input(page)).toHaveValue('message 11.')
  await expect(chat(friend)).toContainText('message 10.')
  for (const person of [page, friend]) await expect(chat(person)).not.toContainText('message 11.')

  await expect(sendButton(page)).toBeEnabled({ timeout: 12_000 })
  await expect(notice(page)).toHaveText(`You are ${name}`)
  await sendButton(page).click()
  for (const person of [page, friend]) await expect(chat(person)).toContainText('message 11.')
})

test('an unknown room is closed, and a new one can be started there', async ({ page }) => {
  await page.goto('/room/0000000000', { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { name: 'This room is closed' })).toBeVisible()
  await expect(input(page)).toBeHidden()
  expect(await behind(page.getByRole('main'))).toBe('plain')
  expect(await lowestContrast(page.locator('body'))).toBeGreaterThanOrEqual(4.5)
  await page.getByRole('link', { name: 'Create a new room' }).click()
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByText('1 person')).toBeVisible()
  await expect(page).not.toHaveURL('/room/0000000000')
})

test('a link that cannot be a room name gets the 404 page', async ({ page }) => {
  const response = await page.goto('/room/!!')
  expect(response?.status()).toBe(404)
  await expect(page).toHaveTitle('Page not found | OTC')
})

test('a room that ended while the person was away shows as closed', async ({ page }) => {
  let joins = 0
  await page.routeWebSocket('**/api/rooms/*', (socket) => {
    // The first socket never hears about the end, like on a locked phone
    if (++joins === 1) socket.connectToServer()
    else void socket.close({ code: 4404, reason: 'Room ended' })
  })
  await page.clock.install()
  await createRoom(page)
  await page.clock.fastForward('06:00')
  await expect(page.getByRole('heading', { name: 'This room is closed' })).toBeVisible()
  expect(joins).toBe(2)
})

test('running out of time while offline does not show the room as closed', async ({ page }) => {
  let offline = false
  await page.routeWebSocket('**/api/rooms/*', (socket) => {
    if (offline) void socket.close({ code: 1001 })
    else socket.connectToServer()
  })
  await page.clock.install()
  await createRoom(page)
  const name = await ownName(page)
  await input(page).fill('before')
  await input(page).press('Enter')
  await expect(chat(page)).toHaveText('Youbefore')

  offline = true
  await page.clock.fastForward('06:00')
  await expect(notice(page)).toHaveText('Connection lost. Reconnecting…')
  await page.clock.runFor('00:30')
  await expect(notice(page)).toHaveText('Connection lost. Reconnecting…')
  await expect(page.getByRole('heading', { name: 'This room is closed' })).toBeHidden()

  offline = false
  // In steps, or the time limit for joining passes before the room's real answer arrives
  await expect(async () => {
    await page.clock.runFor(1000)
    await expect(sendButton(page)).toBeEnabled({ timeout: 500 })
  }).toPass()
  await expect(notice(page)).toHaveText(`You are ${name}`)
  await expect(chat(page)).toHaveText('Youbefore')
})

test('a full room switches to a screen that explains the limit and offers a new room', async ({
  page,
}) => {
  let joins = 0
  let fillRoom = () => {}
  await page.routeWebSocket('**/api/rooms/*', (socket) => {
    joins++
    socket.connectToServer()
    fillRoom = () => {
      socket.send(JSON.stringify({ type: 'full' }))
      void socket.close({ code: 4404, reason: 'Room ended' })
    }
  })
  await createRoom(page)
  fillRoom()
  await expect(page.getByRole('heading', { name: 'Message limit reached' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText('A room can have up to 500 messages')
  await expect(input(page)).toBeHidden()
  // A reconnect would come after 1 second
  await page.waitForTimeout(1500)
  expect(joins).toBe(1)
  await page.getByRole('link', { name: 'Create a new room' }).click()
  await expect(page).toHaveURL('/create')
})

test('a blocked network sees how long to wait, and then joins by itself', async ({ page }) => {
  let joins = 0
  await page.routeWebSocket('**/api/rooms/*', (socket) => {
    if (++joins === 1) void socket.close({ code: 4403, reason: '540000' })
    else socket.connectToServer()
  })
  const { roomId } = await (await page.request.post('/api/rooms')).json()
  await page.clock.install()
  await page.goto(`/room/${roomId}`)
  await expect(page.getByRole('heading', { name: 'Your network is blocked' })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText(/8:5\d|9:00/)
  // A reconnect would come after 1 second
  await page.clock.runFor(5000)
  expect(joins).toBe(1)
  await page.clock.fastForward('09:00')
  // The room itself closes after 5 minutes, but on the server's clock no time has passed
  await expect(sendButton(page)).toBeEnabled()
  expect(joins).toBe(2)
})

test('a room that ends during the chat closes the screen and is not joined again', async ({
  page,
}) => {
  let joins = 0
  let endRoom = () => {}
  await page.routeWebSocket('**/api/rooms/*', (socket) => {
    joins++
    socket.connectToServer()
    endRoom = () => void socket.close({ code: 4404, reason: 'Room ended' })
  })
  await createRoom(page)
  endRoom()
  await expect(page.getByRole('heading', { name: 'This room is closed' })).toBeVisible()
  // A reconnect would come after 1 second
  await page.waitForTimeout(1500)
  expect(joins).toBe(1)
})

// 1024 and 1280 are where the slots move beside the chat and get wider
for (const width of [390, 1024, 1280]) {
  test(`empty ad slots stay invisible and load nothing at ${width}px`, async ({
    page,
    baseURL,
  }) => {
    const thirdParty: string[] = []
    page.on('request', (request) => {
      const { protocol, origin } = new URL(request.url())
      if (protocol.startsWith('http') && origin !== baseURL) thirdParty.push(request.url())
    })
    await page.setViewportSize({ width, height: 800 })
    await createRoom(page)
    await input(page).fill('hello')
    await input(page).press('Enter')
    await expect(chat(page)).toHaveText('Youhello')

    const slots = page.locator('aside[aria-label="Advertisement"]')
    await expect(slots).toHaveCount(3)
    for (const slot of await slots.all()) {
      await expect(slot).toBeEmpty()
      await expect(slot).toBeHidden()
    }
    // AdSense bans chat pages, so its script must never be here
    await expect(page.locator('script[src*="googlesyndication"], ins.adsbygoogle')).toHaveCount(0)
    await page.waitForLoadState('networkidle')
    expect(thirdParty).toEqual([])
  })
}

test('a room that is still open stays open when the time shown has run out', async ({ page }) => {
  await page.clock.install()
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByRole('link', { name: 'Create a new room' }).first().click()
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByText('1 person')).toBeVisible()

  // Like a phone that was locked and missed the messages that kept the room open
  const rejoined = page.waitForEvent('websocket')
  await page.clock.fastForward('06:00')
  await rejoined
  await expect(page.getByText(/Closes in (4:5|5:0)/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Send' })).toBeEnabled()
})

test('reconnecting tells the room which one this person was in', async ({ page }) => {
  const { roomId } = await (await page.request.post('/api/rooms')).json()
  const addresses: string[] = []
  let drop = () => {}
  await page.routeWebSocket(`**/api/rooms/${roomId}**`, (socket) => {
    addresses.push(socket.url())
    socket.connectToServer()
    drop = () => void socket.close()
  })
  await page.goto(`/room/${roomId}`)
  await expect(sendButton(page)).toBeEnabled()
  drop()
  await expect.poll(() => addresses.length).toBe(2)
  expect(addresses[0]).not.toContain('createdAt')
  expect(addresses[1]).toMatch(/createdAt=\d{13}/)
  await expect(sendButton(page)).toBeEnabled()
})

test('joining has a screen of its own, which says what to do when it takes long', async ({
  page,
}) => {
  const { roomId } = await (await page.request.post('/api/rooms')).json()
  let blocked = true
  await page.routeWebSocket(`**/api/rooms/${roomId}**`, (socket) => {
    if (blocked) socket.close()
    else socket.connectToServer()
  })
  await page.clock.install()
  await page.goto(`/room/${roomId}`, { waitUntil: 'networkidle' })
  await expect(page.getByRole('status')).toHaveText('Connecting…')
  await expect(input(page)).toHaveCount(0)
  await page.clock.runFor(9000)
  await expect(page.getByRole('status')).toContainText('try another network')

  // In the middle of the screen, with only the line about the terms at the bottom
  const { width, height } = page.viewportSize()!
  const content = (await page.getByRole('main').boundingBox())!
  expect(content.x + content.width / 2).toBeCloseTo(width / 2, 0)
  expect(content.y + content.height / 2).toBeCloseTo(height / 2, 0)
  const terms = (await page.getByRole('contentinfo').boundingBox())!
  expect(terms.y + terms.height).toBeCloseTo(height, 0)

  blocked = false
  await page.clock.runFor(10_000)
  await expect(input(page)).toBeFocused()
  await expect(page.getByText('You are')).toBeVisible()
})

test('a join that gets no answer is tried again, with more time for each one', async ({ page }) => {
  const { roomId } = await (await page.request.post('/api/rooms')).json()
  let attempts = 0
  await page.routeWebSocket(`**/api/rooms/${roomId}**`, (socket) => {
    if (++attempts === 3) socket.connectToServer()
  })
  await page.clock.install()
  await page.goto(`/room/${roomId}`, { waitUntil: 'networkidle' })
  await page.clock.runFor(7000)
  await expect.poll(() => attempts).toBe(2)
  await page.clock.runFor(7000)
  expect(attempts).toBe(2)
  await page.clock.runFor(5000)
  await expect(sendButton(page)).toBeEnabled()

  // Once inside, no answer is expected any more
  await page.clock.runFor(60_000)
  await expect(sendButton(page)).toBeEnabled()
  expect(attempts).toBe(3)
})

test('a long history that arrives slowly is waited for', async ({ page }) => {
  const { roomId } = await (await page.request.post('/api/rooms')).json()
  let attempts = 0
  let sendHistory: (() => void) | undefined
  await page.routeWebSocket(`**/api/rooms/${roomId}**`, (socket) => {
    attempts++
    socket.connectToServer().onMessage((data) => {
      if (JSON.parse(String(data)).type === 'welcome') sendHistory = () => socket.send(data)
      else socket.send(data)
    })
  })
  await page.clock.install()
  await page.goto(`/room/${roomId}`, { waitUntil: 'networkidle' })
  await page.clock.runFor(100)
  await expect.poll(() => sendHistory).toBeDefined()
  await page.clock.runFor(60_000)
  sendHistory?.()
  await expect(sendButton(page)).toBeEnabled()
  expect(attempts).toBe(1)
})
