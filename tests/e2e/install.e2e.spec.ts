import { test, expect, type APIRequestContext, type Locator, type Page } from '@playwright/test'

const installButton = (page: Page) => page.getByRole('button', { name: 'Install', exact: true })
const open = (page: Page) => page.goto('/', { waitUntil: 'networkidle' })

// One IP address may create only 10 rooms a minute, so every test gets its own
test.use({
  // oxlint-disable-next-line no-empty-pattern -- Playwright needs the braces
  extraHTTPHeaders: async ({}, use) => {
    const byte = () => Math.floor(Math.random() * 256)
    await use({ 'CF-Connecting-IP': `10.${byte()}.${byte()}.${byte()}` })
  },
})

test.beforeEach(async ({ page }) => {
  // The browser may send its own event at any moment, so only the ones from these tests count
  await page.addInitScript(() => {
    addEventListener('beforeinstallprompt', (event) => {
      if (event.isTrusted) event.stopImmediatePropagation()
    })
  })
})

/** What Chromium does when it is ready to install the app. Each offer works once. Counts the prompts in `window.prompts`. */
const offerInstall = (page: Page) =>
  page.evaluate(() => {
    const state = window as unknown as { prompts?: number }
    state.prompts ??= 0
    const event = new Event('beforeinstallprompt', { cancelable: true })
    let used = false
    const prompt = async () => {
      if (used) throw new DOMException('The prompt() method may only be called once')
      used = true
      state.prompts!++
    }
    dispatchEvent(Object.assign(event, { prompt }))
    return event.defaultPrevented
  })

const prompts = (page: Page) =>
  page.evaluate(() => (window as unknown as { prompts?: number }).prompts)

const newRoom = async (request: APIRequestContext) =>
  (await (await request.post('/api/rooms')).json()).roomId as string

test.describe('in a browser that can install apps', () => {
  test('there is no install button until the browser offers it', async ({ page }) => {
    await open(page)
    await expect(page.getByRole('button', { name: 'Create a new room' })).toBeEnabled()
    await expect(installButton(page)).toHaveCount(0)
    // true: the browser keeps its own install bar away
    expect(await offerInstall(page)).toBe(true)
    await expect(installButton(page)).toBeVisible()
  })

  test('an offer that comes before the JavaScript has loaded is not lost', async ({ page }) => {
    let load = () => {}
    const mayLoad = new Promise<void>((resolve) => (load = resolve))
    await page.route('**/*', async (route) => {
      if (route.request().resourceType() === 'script') await mayLoad
      await route.fallback()
    })
    await page.goto('/', { waitUntil: 'commit' })
    await expect(page.getByRole('contentinfo')).toBeAttached()
    await offerInstall(page)
    await expect(page.getByRole('button', { name: 'Create a new room' })).toBeDisabled()

    load()
    await expect(installButton(page)).toBeVisible()
  })

  test('Install can be pressed again after a Cancel, as long as the browser offers it', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await open(page)
    await offerInstall(page)
    await installButton(page).press('Enter')
    await expect.poll(() => prompts(page)).toBe(1)
    await expect(installButton(page)).toBeFocused()

    await offerInstall(page)
    await installButton(page).press('Enter')
    await expect.poll(() => prompts(page)).toBe(2)
    await expect(installButton(page)).toBeFocused()

    // no new offer this time, so the button could do nothing
    await installButton(page).press('Enter')
    await expect(installButton(page)).toHaveCount(0)
    expect(await prompts(page)).toBe(2)
    expect(errors).toEqual([])
  })

  test('the button goes away when the app is installed another way', async ({ page }) => {
    await open(page)
    await offerInstall(page)
    await expect(installButton(page)).toBeVisible()
    await page.evaluate(() => dispatchEvent(new Event('appinstalled')))
    await expect(installButton(page)).toHaveCount(0)
  })

  test('a room has the button too, and going home keeps the offer', async ({ page, request }) => {
    await page.goto(`/room/${await newRoom(request)}`)
    await expect(page.getByRole('button', { name: 'Send' })).toBeEnabled()
    await expect(installButton(page)).toHaveCount(0)
    await offerInstall(page)
    await installButton(page).click()
    await expect.poll(() => prompts(page)).toBe(1)

    await page.getByRole('banner').getByRole('link', { name: 'OTC' }).click()
    await expect(page.getByRole('button', { name: 'Create a new room' })).toBeEnabled()
    await expect(installButton(page)).toBeVisible()
  })
})

const top = async (locator: Locator) => (await locator.boundingBox())!.y
const bottom = async (locator: Locator) => {
  const { y, height } = (await locator.boundingBox())!
  return y + height
}

for (const [width, height] of [
  [320, 568],
  [390, 664],
  // too low for one screen, so here only the kept space stops the page from moving
  [320, 480],
  [844, 390],
  [1366, 625],
] as const) {
  test.describe(`at ${width}x${height}`, () => {
    test.use({ viewport: { width, height } })

    test('nothing on the landing page moves when the button appears', async ({ page }) => {
      await open(page)
      const title = page.getByRole('heading', { level: 1 })
      const others = [
        page.getByRole('banner').getByRole('button', { name: 'Create room' }),
        title,
        page.getByRole('button', { name: 'Create a new room' }),
        page.getByLabel('Room name'),
        page.getByRole('button', { name: 'Join room' }),
        page.getByRole('contentinfo'),
      ]
      const boxes = () => Promise.all(others.map((other) => other.boundingBox()))
      const before = await boxes()
      await offerInstall(page)
      await expect(installButton(page)).toBeInViewport({ ratio: 1 })
      expect(await boxes()).toEqual(before)

      const bubble = page.getByRole('complementary', { name: 'Install OTC' })
      expect(await top(bubble)).toBeGreaterThanOrEqual(await bottom(others[0]))
      expect(await bottom(bubble)).toBeLessThanOrEqual(await top(title))
      expect(await page.evaluate(() => scrollY)).toBe(0)
      // trial clicks fail when something else would get the click
      for (const control of [others[0], others[2], others[3], others[4], installButton(page)]) {
        await control.click({ trial: true })
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    })

    test('the button leaves a room usable', async ({ page, request }) => {
      await page.goto(`/room/${await newRoom(request)}`)
      const message = page.getByLabel('Message', { exact: true })
      await expect(page.getByRole('button', { name: 'Send' })).toBeEnabled()
      for (let count = 1; count <= 8; count++) {
        await message.fill(`message ${count}`)
        await message.press('Enter')
        await expect(page.getByRole('log')).toContainText(`message ${count}`)
      }
      await offerInstall(page)

      const bubble = page.getByRole('complementary', { name: 'Install OTC' })
      if (height <= 480) {
        await expect(bubble).toBeHidden()
      } else {
        await expect(installButton(page)).toBeInViewport({ ratio: 1 })
        expect(await top(bubble)).toBeGreaterThanOrEqual(await bottom(page.getByRole('banner')))
        const messages = page.getByRole('region', { name: 'Messages' })
        expect(await bottom(bubble)).toBeLessThanOrEqual(await top(messages))
      }
      // a phone's keyboard would close if the message box lost focus
      await expect(message).toBeFocused()
      await expect(page.getByText('message 8', { exact: true })).toBeInViewport({ ratio: 1 })
      await message.click({ trial: true })
      await page.getByRole('button', { name: 'Send' }).click({ trial: true })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height)
    })
  })
}

test('a very low screen gets a landing page without the button', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 385 })
  await open(page)
  await offerInstall(page)
  await expect(installButton(page)).toBeVisible()
  await page.setViewportSize({ width: 667, height: 384 })
  await expect(installButton(page)).toBeHidden()
})

for (const [device, hasTouch, sizes] of [
  // 412x539 is an Android phone with its keyboard open
  ['a touch screen', true, { '412x839': true, '412x539': false, '360x560': true, '375x553': true }],
  ['a mouse', false, { '412x839': true, '412x539': true, '412x481': true, '412x480': false }],
] as const) {
  test.describe(`with ${device}`, () => {
    test.use({ hasTouch })

    test('the button in a room makes way when little height is left', async ({ page, request }) => {
      await page.goto(`/room/${await newRoom(request)}`)
      await expect(page.getByRole('button', { name: 'Send' })).toBeEnabled()
      await offerInstall(page)
      for (const [size, visible] of Object.entries(sizes)) {
        const [width, height] = size.split('x').map(Number)
        await page.setViewportSize({ width, height })
        await expect(installButton(page), size).toBeVisible({ visible })
      }
    })
  })
}

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15'

test.describe('on an iPhone', () => {
  test.use({ userAgent: IPHONE, viewport: { width: 390, height: 664 } })

  test('Install explains how to add OTC to the Home Screen', async ({ page }) => {
    await open(page)
    const steps = page.getByRole('dialog', { name: 'Add OTC to your Home Screen' })
    await expect(steps).toBeHidden()

    for (const close of [
      () => steps.getByRole('button', { name: 'Got it' }).click(),
      () => page.keyboard.press('Escape'),
    ]) {
      await installButton(page).click()
      await expect(steps).toBeInViewport({ ratio: 1 })
      await expect(steps.getByRole('listitem')).toHaveCount(3)
      await close()
      await expect(steps).toBeHidden()
      await expect(installButton(page)).toBeFocused()
    }
    await expect(page).toHaveURL('/')
  })

  test('Install explains it in a room too', async ({ page, request }) => {
    await page.goto(`/room/${await newRoom(request)}`)
    await installButton(page).click()
    const steps = page.getByRole('dialog', { name: 'Add OTC to your Home Screen' })
    await expect(steps).toBeInViewport({ ratio: 1 })
    await steps.getByRole('button', { name: 'Got it' }).click()
    await expect(steps).toBeHidden()
    await expect(installButton(page)).toBeFocused()
  })

  test('steps that do not fit on the screen open at their start', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 400 })
    await open(page)
    await installButton(page).click()
    const title = page.getByRole('heading', { name: 'Add OTC to your Home Screen' })
    await expect(title).toBeInViewport({ ratio: 1 })
    await expect(title).toBeFocused()
    await page.getByRole('button', { name: 'Got it' }).click()
    await expect(title).toBeHidden()
  })

  test('the steps stay open when the phone is turned sideways', async ({ page }) => {
    await open(page)
    await installButton(page).click()
    await page.setViewportSize({ width: 750, height: 340 })
    await expect(installButton(page)).toBeHidden()
    await page.getByRole('button', { name: 'Got it' }).click()
    // an open dialog would keep the page behind it blocked
    await page.getByLabel('Room name').click()
  })

  test('there is no button inside the installed app', async ({ page }) => {
    await page.addInitScript(() => {
      const original = window.matchMedia.bind(window)
      window.matchMedia = (query) =>
        original(query.includes('display-mode: standalone') ? 'all' : query)
    })
    await open(page)
    await expect(page.getByRole('button', { name: 'Create a new room' })).toBeEnabled()
    await expect(installButton(page)).toHaveCount(0)
  })
})

test.describe('with the user agent of a Mac', () => {
  test.use({ userAgent: MAC })

  for (const [device, touchPoints] of [
    ['an iPad', 5],
    ['a Mac', 0],
  ] as const) {
    test(`${device} ${touchPoints ? 'gets the button' : 'gets no button'}`, async ({ page }) => {
      await page.addInitScript((value) => {
        Object.defineProperty(navigator, 'maxTouchPoints', { get: () => value })
      }, touchPoints)
      await open(page)
      await expect(page.getByRole('button', { name: 'Create a new room' })).toBeEnabled()
      await expect(installButton(page)).toHaveCount(touchPoints ? 1 : 0)
    })
  }
})

test('the manifest and its icons load', async ({ page, request }) => {
  await page.goto('/')
  const href = (await page.locator('link[rel="manifest"]').getAttribute('href'))!
  const response = await request.get(href)
  expect(response.status()).toBe(200)
  const manifest = await response.json()
  expect(manifest).toMatchObject({ short_name: 'OTC', start_url: '/', display: 'standalone' })

  const icons: { src: string; sizes: string; purpose?: string }[] = manifest.icons
  // Chromium wants both sizes before it offers the install
  expect(icons.map(({ sizes }) => sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']))
  expect(icons.some(({ purpose }) => purpose === 'maskable')).toBe(true)
  const touchIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
  for (const { src, sizes } of [...icons, { src: touchIcon!, sizes: '192x192' }]) {
    const icon = await request.get(src)
    expect(icon.headers()['content-type'], src).toBe('image/png')
    // a PNG's width and height are at bytes 16 and 20
    const png = await icon.body()
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, src).toBe(sizes)
  }
})

test.describe('without internet', () => {
  for (const path of ['/', '/room/k7m2x9p4qd']) {
    test(`${path} says so, and loads once the connection is back`, async ({ page, context }) => {
      // Playwright brings the page back online a moment before the service worker,
      // so hold the browser's own event and send it once both are back.
      await page.addInitScript(() =>
        addEventListener('online', (event) => event.isTrusted && event.stopImmediatePropagation()),
      )
      await page.goto('/how-it-works')
      await page.evaluate(() => navigator.serviceWorker.ready)
      await context.setOffline(true)
      await page.goto(path)
      await expect(page).toHaveTitle("You're offline | OTC")
      const reloaded = page.waitForEvent('load')
      await page.getByRole('button', { name: 'Try again' }).click()
      await reloaded
      await expect(page.getByRole('heading', { name: "You're offline" })).toBeVisible()

      await context.setOffline(false)
      await page.evaluate(() => {
        // from a timer, because the reload would cut this call short
        setTimeout(() => dispatchEvent(new Event('online')))
      })
      await expect(page).not.toHaveTitle("You're offline | OTC")
      await expect(page).toHaveURL(path)
      await expect(page.getByRole('button', { name: 'Create a new room' })).toBeEnabled()
    })
  }

  test('nothing from the site or a room is kept for offline use', async ({ page, request }) => {
    await open(page)
    await page.evaluate(() => navigator.serviceWorker.ready)
    // the second page load goes through the service worker
    await page.goto(`/room/${await newRoom(request)}`)
    await expect(page.getByRole('button', { name: 'Send' })).toBeEnabled()
    expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
    expect(await page.evaluate(() => caches.keys())).toEqual([])
  })
})
