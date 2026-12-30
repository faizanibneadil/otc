import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { exports } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  type ChatMessage,
  MAX_MESSAGE_LENGTH,
  ROOM_ENDED_CODE,
  type ServerEvent,
} from '@/rooms/protocol'

const MINUTE = 60_000
const START = new Date('2030-01-01T00:00:00Z').getTime()

const sockets: WebSocket[] = []

// Only Date is mocked, so sockets and promises keep running in real time
beforeEach(() => void vi.setSystemTime(START))
afterEach(() => {
  for (const socket of sockets.splice(0)) socket.close()
  vi.useRealTimers()
})

const url = (path: string) => `https://otc.test/api/rooms${path}`
const stubOf = (roomId: string) => exports.ChatRoom.getByName(roomId)
const setMinute = (minutes: number) => vi.setSystemTime(START + minutes * MINUTE)

async function createRoom() {
  const response = await exports.default.fetch(url(''), { method: 'POST' })
  expect(response.status).toBe(201)
  return (await response.json<{ roomId: string }>()).roomId
}

/** Connects like a browser does and records everything the room sends. */
async function connect(roomId: string, secret: string = crypto.randomUUID()) {
  const response = await exports.default.fetch(url(`/${roomId}?_pk=${secret}`), {
    headers: { Upgrade: 'websocket' },
  })
  expect(response.status).toBe(101)

  const socket = response.webSocket!
  const events: ServerEvent[] = []
  let closeCode: number | undefined
  socket.addEventListener('message', ({ data }) => void events.push(JSON.parse(data as string)))
  socket.addEventListener('close', ({ code }) => void (closeCode = code))
  socket.accept()
  sockets.push(socket)

  const all = <T extends ServerEvent['type']>(type: T) =>
    events.filter((event): event is Extract<ServerEvent, { type: T }> => event.type === type)

  return {
    socket,
    welcomes: () => all('welcome'),
    texts: () => all('message').map(({ message }) => message.text),
    lastMessage: () => all('message').at(-1)!,
    people: () => all('people').at(-1)?.count,
    closeCode: () => closeCode,
    say: (text: string) => socket.send(JSON.stringify({ type: 'message', text })),
  }
}

async function join(roomId: string, secret?: string) {
  const person = await connect(roomId, secret)
  await vi.waitFor(() => expect(person.welcomes()).toHaveLength(1))
  return { ...person, welcome: person.welcomes()[0] }
}

/** Sends a message and waits until the sender sees it. */
async function say(person: Awaited<ReturnType<typeof join>>, text: string) {
  person.say(text)
  await vi.waitFor(() => expect(person.texts().at(-1)).toBe(text))
  return person.lastMessage()
}

async function expectEnded(roomId: string) {
  const late = await connect(roomId)
  await vi.waitFor(() => expect(late.closeCode()).toBe(ROOM_ENDED_CODE))
  expect(late.welcomes()).toEqual([])
}

describe('creating and joining', () => {
  test('every room gets its own easy to read ID', async () => {
    const ids = await Promise.all([createRoom(), createRoom(), createRoom()])
    expect(new Set(ids).size).toBe(3)
    for (const id of ids) expect(id).toMatch(/^[0-9a-hjkmnp-tv-z]{10}$/)
  })

  test('a new room is empty and reports when it will end', async () => {
    const { welcome } = await join(await createRoom())
    expect(welcome.messages).toEqual([])
    expect(welcome.expiresAt).toBe(START + 5 * MINUTE)
  })

  test('an ID typed in capitals opens the same room', async () => {
    const roomId = await createRoom()
    await say(await join(roomId), 'hello')
    const { welcome } = await join(roomId.toUpperCase())
    expect(welcome.messages.map(({ text }) => text)).toEqual(['hello'])
  })

  test('an unknown room closes with the room ended code', () => expectEnded('0000000000'))

  test('a plain HTTP request to a room is refused', async () => {
    const response = await exports.default.fetch(url(`/${await createRoom()}`))
    expect(response.status).toBe(426)
  })
})

describe('messages', () => {
  test('reach everyone in the room, sender included, and nobody else', async () => {
    const roomId = await createRoom()
    const [ali, sara, stranger] = [
      await join(roomId),
      await join(roomId),
      await join(await createRoom()),
    ]
    await say(ali, 'salam 👋 <b>hi</b>')
    await say(sara, 'walaikum salam')

    for (const person of [ali, sara]) {
      await vi.waitFor(() =>
        expect(person.texts()).toEqual(['salam 👋 <b>hi</b>', 'walaikum salam']),
      )
    }
    expect(sara.lastMessage().message).toEqual({
      id: 2,
      senderId: sara.welcome.senderId,
      text: 'walaikum salam',
      sentAt: START,
    })
    expect(stranger.texts()).toEqual([])
  })

  test("the sender's private key is never shown", async () => {
    const roomId = await createRoom()
    const [ali, sara] = [await join(roomId, 'ali-secret'), await join(roomId, 'sara-secret')]
    expect(ali.welcome.senderId).not.toBe(sara.welcome.senderId)
    expect(JSON.stringify([ali.welcome, await say(ali, 'hi')])).not.toContain('ali-secret')
  })

  test('are trimmed and may be exactly as long as the limit', async () => {
    const ali = await join(await createRoom())
    const longest = 'x'.repeat(MAX_MESSAGE_LENGTH)
    ali.say(`  ${longest}\n`)
    await vi.waitFor(() => expect(ali.texts()).toEqual([longest]))
  })

  test('that are invalid are ignored and do not keep the room alive', async () => {
    const roomId = await createRoom()
    const ali = await join(roomId)
    setMinute(2)
    for (const data of [
      'not json',
      'null',
      '{}',
      JSON.stringify({ type: 'welcome', text: 'x' }),
      JSON.stringify({ type: 'message', text: 42 }),
      JSON.stringify({ type: 'message', text: ' \n ' }),
      JSON.stringify({ type: 'message', text: 'x'.repeat(MAX_MESSAGE_LENGTH + 1) }),
      new Uint8Array([1, 2, 3]),
    ]) {
      ali.socket.send(data)
    }
    const { welcome } = await join(roomId)
    expect(welcome).toMatchObject({ messages: [], expiresAt: START + 5 * MINUTE })

    // Ali's messages are handled in order, so by now all the invalid ones have been
    expect((await say(ali, 'still connected')).message.id).toBe(1)
    expect(ali.texts()).toEqual(['still connected'])
  })
})

describe('people count', () => {
  test('follows joins and leaves', async () => {
    const roomId = await createRoom()
    const ali = await join(roomId)
    await vi.waitFor(() => expect(ali.people()).toBe(1))

    const sara = await join(roomId)
    for (const person of [ali, sara]) await vi.waitFor(() => expect(person.people()).toBe(2))

    sara.socket.close()
    await vi.waitFor(() => expect(ali.people()).toBe(1))
  })

  test('a refresh does not count the same person twice', async () => {
    const roomId = await createRoom()
    const ali = await join(roomId)
    const sara = await join(roomId, 'sara')
    // The new page can connect before the old socket is gone
    const refreshed = await join(roomId, 'sara')
    sara.socket.close()
    for (const person of [ali, refreshed]) await vi.waitFor(() => expect(person.people()).toBe(2))
  })
})

describe('history', () => {
  test('late joiners get all earlier messages in order', async () => {
    const roomId = await createRoom()
    const ali = await join(roomId)
    for (const text of ['one', 'two', 'three']) await say(ali, text)

    const { welcome } = await join(roomId)
    expect(welcome.messages.map(({ text }) => text)).toEqual(['one', 'two', 'three'])
  })

  test('after a refresh, own messages are still own messages', async () => {
    const roomId = await createRoom()
    const before = await join(roomId, 'ali')
    await say(before, 'mine')
    before.socket.close()

    const { welcome } = await join(roomId, 'ali')
    expect(welcome.senderId).toBe(before.welcome.senderId)
    expect(welcome.messages).toMatchObject([{ text: 'mine', senderId: welcome.senderId }])
  })

  test('only the latest 500 messages are sent', async () => {
    const roomId = await createRoom()
    await runInDurableObject(stubOf(roomId), (_, { storage }) => {
      for (let n = 1; n <= 501; n++) {
        storage.sql.exec(
          'INSERT INTO messages (senderId, text, sentAt) VALUES (?, ?, ?)',
          'a',
          `${n}`,
          START,
        )
      }
    })
    const { messages } = (await join(roomId)).welcome
    expect(messages.map(({ id }: ChatMessage) => id)).toEqual(
      Array.from({ length: 500 }, (_, index) => index + 2),
    )
  })

  test('the room and its open sockets survive hibernation', async () => {
    const roomId = await createRoom()
    const [ali, sara] = [await join(roomId), await join(roomId)]
    await say(ali, 'before')
    await evictDurableObject(stubOf(roomId))

    const { message } = await say(ali, 'after')
    expect(message.senderId).toBe(ali.welcome.senderId)
    await vi.waitFor(() => expect(sara.texts()).toEqual(['before', 'after']))
    expect((await join(roomId)).welcome.messages).toHaveLength(2)
  })
})

describe('deletion', () => {
  const alarmOf = (roomId: string) =>
    runInDurableObject(stubOf(roomId), (_, { storage }) => storage.getAlarm())

  /** Lets the room's own alarm go off now, without waiting for the real time to pass. */
  const fireAlarm = async (roomId: string) =>
    expect(await runDurableObjectAlarm(stubOf(roomId))).toBe(true)

  async function expectDeleted(roomId: string, people: Awaited<ReturnType<typeof join>>[]) {
    for (const person of people) {
      await vi.waitFor(() => expect(person.closeCode()).toBe(ROOM_ENDED_CODE))
    }
    await expectEnded(roomId)
    await runInDurableObject(stubOf(roomId), async (_, { storage }) => {
      const tables = storage.sql.exec("SELECT name FROM sqlite_master WHERE name = 'messages'")
      expect(tables.toArray()).toEqual([])
      expect([...storage.kv.list()]).toEqual([])
      expect(await storage.getAlarm()).toBeNull()
    })
  }

  test('a room nobody writes in ends 5 minutes after creation', async () => {
    const roomId = await createRoom()
    const ali = await join(roomId)
    expect(await alarmOf(roomId)).toBe(START + 5 * MINUTE)

    setMinute(5)
    await fireAlarm(roomId)
    await expectDeleted(roomId, [ali])
  })

  test('each message gives the room 5 more minutes, joining does not', async () => {
    const roomId = await createRoom()
    const ali = await join(roomId)
    setMinute(4)
    const { expiresAt } = await say(ali, 'still here')
    expect(expiresAt).toBe(START + 9 * MINUTE)

    setMinute(8)
    const sara = await join(roomId)
    expect(sara.welcome.expiresAt).toBe(START + 9 * MINUTE)
    expect(await alarmOf(roomId)).toBe(START + 9 * MINUTE)

    setMinute(9)
    await fireAlarm(roomId)
    await expectDeleted(roomId, [ali, sara])
  })

  test('an alarm that goes off early leaves the room alone and is set again', async () => {
    const roomId = await createRoom()
    const ali = await join(roomId)
    setMinute(4)
    await say(ali, 'just in time')
    setMinute(5)
    await fireAlarm(roomId)

    expect(await alarmOf(roomId)).toBe(START + 9 * MINUTE)
    await say(ali, 'still open')
    expect(ali.closeCode()).toBeUndefined()
  })

  test('a busy room still ends 1 hour after creation', async () => {
    const roomId = await createRoom()
    const ali = await join(roomId)
    for (let minute = 4; minute <= 56; minute += 4) {
      setMinute(minute)
      const { expiresAt } = await say(ali, `minute ${minute}`)
      expect(expiresAt).toBe(START + Math.min(minute + 5, 60) * MINUTE)
    }
    setMinute(59)
    expect((await say(ali, 'last words')).expiresAt).toBe(START + 60 * MINUTE)
    expect(await alarmOf(roomId)).toBe(START + 60 * MINUTE)

    setMinute(60)
    await fireAlarm(roomId)
    await expectDeleted(roomId, [ali])
  })

  test('a room that restarts after ending leaves nothing behind', async () => {
    const roomId = await createRoom()
    const ali = await join(roomId)
    setMinute(5)
    await fireAlarm(roomId)
    await evictDurableObject(stubOf(roomId))
    // Starts PartyServer again, which stores the room name, like a late socket close does
    await runInDurableObject(stubOf(roomId), (room) => room.setName(roomId))
    await expectDeleted(roomId, [ali])
  })

  test('one room ending does not touch another', async () => {
    const [ending, other] = [await createRoom(), await createRoom()]
    const sara = await join(other)
    setMinute(4)
    await say(sara, 'busy here')
    setMinute(5)
    await fireAlarm(ending)

    await expectEnded(ending)
    await say(sara, 'still busy')
    expect((await join(other)).welcome.messages).toHaveLength(2)
  })
})
