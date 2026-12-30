import { test, expect, type Page } from '@playwright/test'

// The room's rules are covered in tests/rooms. These check that a real browser can reach it.

/** Opens a room socket in the page and records what arrives in `window.room`. */
const openRoom = (page: Page, roomId: string) =>
  page.evaluate((id) => {
    const socket = new WebSocket(`${location.origin.replace('http', 'ws')}/api/rooms/${id}`)
    const room = { socket, received: [] as string[], closeCode: 0 }
    socket.onmessage = ({ data }) => room.received.push(data)
    socket.onclose = ({ code }) => (room.closeCode = code)
    Object.assign(window, { room })
  }, roomId)

const received = (page: Page) => page.evaluate(() => (window as any).room.received.join('\n'))

test('two browsers chat in a room', async ({ page, context, request }) => {
  const { roomId } = await (await request.post('/api/rooms')).json()
  const other = await context.newPage()
  for (const tab of [page, other]) {
    await tab.goto('/')
    await openRoom(tab, roomId)
    await expect.poll(() => received(tab)).toContain('"type":"welcome"')
  }
  await expect.poll(() => received(page)).toContain('"count":2')

  await page.evaluate(() =>
    (window as any).room.socket.send(JSON.stringify({ type: 'message', text: 'salam' })),
  )
  for (const tab of [page, other])
    await expect.poll(() => received(tab)).toContain('"text":"salam"')
})

test('an unknown room tells the browser it has ended, without a delay', async ({ page }) => {
  await page.goto('/')
  await openRoom(page, '0000000000')
  await expect
    .poll(() => page.evaluate(() => (window as any).room.closeCode), { timeout: 3000 })
    .toBe(4404)
})
