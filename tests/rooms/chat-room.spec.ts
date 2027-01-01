import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { env, exports } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest'
import {
  BLOCKED_CODE,
  type ChatMessage,
  FLOOD_CODE,
  LEFT_CODE,
  MAX_KEY_LENGTH,
  MAX_MESSAGE_LENGTH,
  MAX_ROOM_MESSAGES,
  MAX_VOICE_LENGTH,
  type OpenRoom,
  parseRoomId,
  PIN_NEEDED_CODE,
  ROOM_ENDED_CODE,
  type ServerEvent,
  TOO_MANY_PINS_CODE,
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

const requestRoom = (options: object = {}) =>
  exports.default.fetch(url(''), { method: 'POST', body: JSON.stringify(options) })

async function createRoom(options?: object) {
  const response = await requestRoom(options)
  expect(response.status).toBe(201)
  return (await response.json<{ roomId: string }>()).roomId
}

/** Connects like a browser does and records everything the room sends. */
async function connect(
  roomId: string,
  secret: string = crypto.randomUUID(),
  ip?: string,
  pin = '',
) {
  const response = await exports.default.fetch(url(`/${roomId}?_pk=${secret}&pin=${pin}`), {
    headers: { Upgrade: 'websocket', ...(ip && { 'CF-Connecting-IP': ip }) },
  })
  expect(response.status).toBe(101)

  const socket = response.webSocket!
  const events: ServerEvent[] = []
  let closeCode: number | undefined
  let closeReason: string | undefined
  socket.addEventListener('message', ({ data }) => void events.push(JSON.parse(data as string)))
  socket.addEventListener('close', ({ code, reason }) => {
    closeCode = code
    closeReason = reason
  })
  socket.accept()
  sockets.push(socket)

  const all = <T extends ServerEvent['type']>(type: T) =>
    events.filter((event): event is Extract<ServerEvent, { type: T }> => event.type === type)

  return {
    socket,
    welcomes: () => all('welcome'),
    texts: () => all('message').map(({ message }) => message.text),
    ownTexts: () =>
      all('message')
        .filter(({ message }) => message.senderId === all('welcome')[0].senderId)
        .map(({ message }) => message.text),
    lastMessage: () => all('message').at(-1)!,
    refused: () => all('rate-limited'),
    toldFull: () => all('full').length > 0,
    people: () => all('people').at(-1)?.count,
    closeCode: () => closeCode,
    closeReason: () => closeReason,
    sayVoice: (audio: string, seconds: unknown = 3) =>
      socket.send(JSON.stringify({ type: 'voice', voice: { audio, seconds } })),
    say: (text: string) => socket.send(JSON.stringify({ type: 'message', text })),
  }
}

async function join(roomId: string, secret?: string, ip?: string, pin?: string) {
  const person = await connect(roomId, secret, ip, pin)
  await vi.waitFor(() => expect(person.welcomes()).toHaveLength(1))
  return { ...person, welcome: person.welcomes()[0] }
}

/** Sends a message and waits until the sender sees it. */
async function say(person: Awaited<ReturnType<typeof join>>, text: string) {
  person.say(text)
  await vi.waitFor(() => expect(person.texts().at(-1)).toBe(text))
  return person.lastMessage()
}

/** Sends numbered messages all at once and waits until each is shown or refused. */
async function flood(person: Awaited<ReturnType<typeof join>>, count: number) {
  const answered = () => person.ownTexts().length + person.refused().length
  const before = answered()
  for (let n = 1; n <= count; n++) person.say(`spam ${n}`)
  await vi.waitFor(() => expect(answered()).toBe(before + count))
}

/**
 * Cloudflare's limiter counts in real time, and locally it starts over at every full period. Waits
 * for the next one if this one is almost over, so that a test does not run across both.
 */
async function freshPeriod(seconds: number) {
  const left = seconds * 1000 - (vi.getRealSystemTime() % (seconds * 1000))
  if (left < 4000) await new Promise((resolve) => setTimeout(resolve, left + 50))
}

async function expectEnded(roomId: string) {
  const late = await connect(roomId)
  await vi.waitFor(() => expect(late.closeCode()).toBe(ROOM_ENDED_CODE))
  expect(late.welcomes()).toEqual([])
}

describe('creating and joining', () => {
  test('every room without a name gets a random one of its own', async () => {
    const ids = await Promise.all([createRoom(), createRoom(), createRoom()])
    expect(new Set(ids).size).toBe(3)
    for (const id of ids) expect(id).toMatch(/^[a-z]+-[a-z]+(-\d+)?$/)
  })

  test('a new room is empty and reports when it will end', async () => {
    const { welcome } = await join(await createRoom())
    expect(welcome.messages).toEqual([])
    expect(welcome.expiresAt).toBe(START + 5 * MINUTE)
  })

  test('a name typed in capitals opens the same room', async () => {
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

describe('room names', () => {
  test.each([
    ['Friday Plans!', 'friday-plans'],
    ["  Ali's   room ", 'alis-room'],
    ['دوستوں کی محفل', 'دوستوں-کی-محفل'],
    ['हमारी चैट', 'हमारी-चैट'],
    ['https://otc.devslix.com/room/friday-plans?utm_source=x', 'friday-plans'],
    [`join https://otc.devslix.com/room/${encodeURIComponent('हमारी-चैट')}`, 'हमारी-चैट'],
    ['', null],
    ['!!! 👋', null],
    ['https://otc.devslix.com/room/%', null],
    ['x'.repeat(30), 'x'.repeat(30)],
    ['x'.repeat(31), null],
  ])('"%s" becomes %s, and stays that when read again', (typed, roomId) => {
    expect(parseRoomId(typed)).toBe(roomId)
    if (roomId) expect(parseRoomId(roomId)).toBe(roomId)
  })

  test('a taken name is refused, however it is written, until the room ends', async () => {
    expect(await createRoom({ name: 'Friday Plans' })).toBe('friday-plans')
    const ali = await join('friday-plans')
    await say(ali, 'hello')
    expect((await requestRoom({ name: 'friday  PLANS', pin: '123456' })).status).toBe(409)
    expect((await join('friday-plans')).welcome.messages).toHaveLength(1)

    setMinute(5)
    await runDurableObjectAlarm(stubOf('friday-plans'))
    expect(await createRoom({ name: 'Friday Plans' })).toBe('friday-plans')
    expect((await join('friday-plans')).welcome.messages).toEqual([])
    expect(ali.closeCode()).toBe(ROOM_ENDED_CODE)
  })

  test('of two people who ask for the same name at once, one gets it', async () => {
    const answers = await Promise.all([
      requestRoom({ name: 'race' }),
      requestRoom({ name: 'race' }),
    ])
    expect(answers.map(({ status }) => status).toSorted()).toEqual([201, 409])
  })

  test.each([
    'not json',
    '{"name":""}',
    '{"name":5}',
    '{"name":"ok","pin":123456}',
    '{"pin":"12345"}',
    '{"pin":"1234567"}',
    '{"pin":null}',
  ])('the invalid request %s creates nothing', async (body) => {
    const response = await exports.default.fetch(url(''), { method: 'POST', body })
    expect(response.status).toBe(400)
  })
})

describe('private rooms', () => {
  const expectRefused = async (code: number, ...args: Parameters<typeof connect>) => {
    const person = await connect(...args)
    await vi.waitFor(() => expect(person.closeCode()).toBe(code))
    expect(person.welcomes()).toEqual([])
  }

  test('only open with the PIN, which people inside can see', async () => {
    const roomId = await createRoom({ pin: '042731' })
    await expectRefused(PIN_NEEDED_CODE, roomId)
    await expectRefused(PIN_NEEDED_CODE, roomId, 'sara', undefined, '042732')
    expect((await join(roomId, 'sara', undefined, '042731')).welcome.pin).toBe('042731')
    expect((await join(await createRoom())).welcome.pin).toBeUndefined()
  })

  test('let people back in without the PIN, but nobody else', async () => {
    const roomId = await createRoom({ pin: '123456' })
    const ali = await join(roomId, 'ali', undefined, '123456')
    ali.socket.close()
    await evictDurableObject(stubOf(roomId))
    await join(roomId, 'ali')
    await expectRefused(PIN_NEEDED_CODE, roomId, 'sara')
    // What others see of Ali does not work as his key
    await expectRefused(PIN_NEEDED_CODE, roomId, ali.welcome.senderId)
  })

  test('make a visitor wait 10 minutes after 4 wrong PINs, and nobody else', async () => {
    const roomId = await createRoom({ pin: '123456' })
    const ali = await join(roomId, 'ali', '1.1.1.1', '123456')
    for (const pin of ['000001', '000002', '000003']) {
      await expectRefused(PIN_NEEDED_CODE, roomId, 'x', '1.1.1.1', pin)
    }
    await expectRefused(TOO_MANY_PINS_CODE, roomId, 'x', '1.1.1.1', '000004')
    // A quiet room loses its memory
    await evictDurableObject(stubOf(roomId))
    setMinute(4)
    await say(ali, 'still here')
    const blocked = await connect(roomId, 'x', '1.1.1.1', '123456')
    await vi.waitFor(() => expect(blocked.closeReason()).toBe(`${6 * MINUTE}`))
    // Told so before typing, also from another network
    await expectRefused(TOO_MANY_PINS_CODE, roomId, 'x', '9.9.9.9')
    await join(roomId, 'sara', '1.1.1.1', '123456')

    setMinute(8)
    await say(ali, 'still here')
    setMinute(10)
    await join(roomId, 'x', '1.1.1.1', '123456')
  })

  test('count a wrong PIN once when the same visitor sends it again', async () => {
    const roomId = await createRoom({ pin: '123456' })
    // More than the 12 that block a network, and older ones can arrive late
    for (let n = 0; n < 5; n++) {
      for (const pin of ['000001', '000002', '000003', '12345', '1234567']) {
        await expectRefused(PIN_NEEDED_CODE, roomId, 'x', '1.1.1.1', pin)
      }
      // A quiet room loses its memory
      await evictDurableObject(stubOf(roomId))
    }
    await runInDurableObject(stubOf(roomId), (_, { storage }) =>
      expect(storage.kv.get('wrongPins')).toBe(3),
    )
    await expectRefused(TOO_MANY_PINS_CODE, roomId, 'x', '1.1.1.1', '000004')
    // Blocked means blocked, also for a PIN that was counted before and for the right one
    for (const pin of ['000001', '123456']) {
      await expectRefused(TOO_MANY_PINS_CODE, roomId, 'x', '1.1.1.1', pin)
    }
  })

  test('stop a network that poses as many visitors, and nobody else', async () => {
    const roomId = await createRoom({ pin: '123456' })
    for (let n = 1; n < 12; n++) {
      await expectRefused(PIN_NEEDED_CODE, roomId, `x${n}`, '1.1.1.1', '000000')
    }
    await expectRefused(TOO_MANY_PINS_CODE, roomId, 'x12', '1.1.1.1', '000000')
    await expectRefused(TOO_MANY_PINS_CODE, roomId, 'x13', '1.1.1.1', '123456')
    await join(roomId, 'sara', '2.2.2.2', '123456')
  })

  test('let nobody new in after 1000 wrong PINs', async () => {
    const roomId = await createRoom({ pin: '123456' })
    await join(roomId, 'ali', '3.3.3.3', '123456')
    await runInDurableObject(stubOf(roomId), (_, { storage }) => storage.kv.put('wrongPins', 999))
    const last = await connect(roomId, 'x', '1.1.1.1', '000000')
    await vi.waitFor(() => expect(last.closeCode()).toBe(TOO_MANY_PINS_CODE))
    expect(last.closeReason()).toBe('')
    await expectRefused(TOO_MANY_PINS_CODE, roomId, 'x', '2.2.2.2', '123456')
    await join(roomId, 'ali', '3.3.3.3')
  })
})

describe('the list of open rooms', () => {
  /** Watches the list like the home page does. Rooms of other tests can be in it too. */
  async function watch() {
    const response = await exports.default.fetch(url(''), { headers: { Upgrade: 'websocket' } })
    const socket = response.webSocket!
    let rooms: OpenRoom[] = []
    socket.addEventListener('message', ({ data }) => void (rooms = JSON.parse(data as string)))
    socket.accept()
    sockets.push(socket)
    return (roomId: string) => rooms.find((room) => room.roomId === roomId)
  }

  test('shows public and private rooms right away, without the PIN', async () => {
    const find = await watch()
    const [open, locked] = [await createRoom(), await createRoom({ pin: '123456' })]
    await join(open)
    await join(locked, 'ali', undefined, '123456')
    await vi.waitFor(() => {
      expect(find(open)).toEqual({ roomId: open, isPrivate: false })
      expect(find(locked)).toEqual({ roomId: locked, isPrivate: true })
    })
    const findLater = await watch()
    await vi.waitFor(() => expect(findLater(locked)).toBeDefined())
  })

  test('still reaches open home pages after the list slept', async () => {
    const find = await watch()
    await evictDurableObject(exports.Lobby.getByName('lobby'))
    const roomId = await createRoom()
    await join(roomId)
    await vi.waitFor(() => expect(find(roomId)).toBeDefined())
  })

  test('drops a room the moment it ends', async () => {
    const find = await watch()
    const roomId = await createRoom()
    await join(roomId)
    await vi.waitFor(() => expect(find(roomId)).toBeDefined())
    setMinute(5)
    await runDurableObjectAlarm(stubOf(roomId))
    await vi.waitFor(() => expect(find(roomId)).toBeUndefined())
  })

  test('has only rooms with someone inside', async () => {
    const find = await watch()
    const [unopened, roomId] = [await createRoom(), await createRoom()]
    const [ali, sara] = [await join(roomId, 'ali'), await join(roomId)]
    await vi.waitFor(() => expect(find(roomId)).toBeDefined())
    expect(find(unopened)).toBeUndefined()

    sara.socket.close(LEFT_CODE)
    await vi.waitFor(() => expect(ali.people()).toBe(1))
    expect(find(roomId)).toBeDefined()
    ali.socket.close()
    await vi.waitFor(() => expect(find(roomId)).toBeUndefined())
    await join(roomId, 'ali')
    await vi.waitFor(() => expect(find(roomId)).toBeDefined())
  })

  test('keeps a new room that has the name of one that ended', async () => {
    const roomId = await createRoom({ name: 'again' })
    setMinute(5)
    await runDurableObjectAlarm(stubOf(roomId))
    await createRoom({ name: 'again' })
    await join(roomId)
    await exports.Lobby.getByName('lobby').remove(roomId, START)
    const find = await watch()
    await vi.waitFor(() => expect(find(roomId)).toBeDefined())
  })

  test('also answers a plain HTTP request, for browsers that block WebSockets', async () => {
    const roomId = await createRoom({ pin: '123456' })
    await join(roomId, 'ali', undefined, '123456')
    await vi.waitFor(async () => {
      const response = await exports.default.fetch(url(''))
      expect(response.headers.get('Cache-Control')).toBe('no-store')
      expect(await response.json()).toContainEqual({ roomId, isPrivate: true })
    })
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
      senderName: sara.welcome.name,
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

describe('voice messages', () => {
  const audio = 'data:audio/mp4;base64,AAAA'

  test('reach everyone in the room, but are not stored', async () => {
    const roomId = await createRoom()
    const [ali, sara] = [await join(roomId), await join(roomId)]
    setMinute(3)
    ali.sayVoice(audio)
    for (const person of [ali, sara]) {
      await vi.waitFor(() => expect(person.texts()).toEqual(['']))
      expect(person.lastMessage().message.voice).toEqual({ audio, seconds: 3 })
      expect(person.lastMessage().expiresAt).toBe(START + 8 * MINUTE)
    }

    const { messages } = (await join(roomId)).welcome
    expect(messages).toHaveLength(1)
    expect(messages[0].text).toBe('')
    expect(messages[0].voice).toBeUndefined()
    await runInDurableObject(stubOf(roomId), (_, { storage }) => {
      const rows = storage.sql.exec('SELECT * FROM messages').toArray()
      expect(JSON.stringify(rows)).not.toContain('base64')
    })
  })

  test('as long as the limit arrive whole', async () => {
    const ali = await join(await createRoom())
    const prefix = 'data:audio/webm;base64,'
    const longest = prefix + 'A'.repeat(Math.floor((MAX_VOICE_LENGTH - prefix.length) / 4) * 4)
    ali.sayVoice(longest)
    await vi.waitFor(() => expect(ali.texts()).toHaveLength(1))
    expect(ali.lastMessage().message.voice!.audio === longest).toBe(true)
  })

  test('that are invalid are ignored', async () => {
    const ali = await join(await createRoom())
    ali.sayVoice('https://example.com/a.mp4')
    ali.sayVoice('data:text/html;base64,AAAA')
    ali.sayVoice('data:audio/mp4;base64,')
    ali.sayVoice('data:audio/mp4;base64,AAAAA')
    await say(ali, 'still here')

    // Or the next ones would go over the limit
    vi.setSystemTime(START + 10_000)
    ali.sayVoice('data:audio/mp4;base64,AA A')
    ali.sayVoice('data:audio/mp4;base64,' + 'AAAA'.repeat(MAX_VOICE_LENGTH / 4))
    ali.sayVoice(audio, 0)
    ali.sayVoice(audio, 61)
    ali.sayVoice(audio, '3')
    ali.socket.send(JSON.stringify({ type: 'voice', voice: null }))
    await say(ali, 'and here')
    expect(ali.texts()).toEqual(['still here', 'and here'])
  })

  test('count as five messages towards the limit', async () => {
    const ali = await join(await createRoom())
    for (let n = 1; n <= 3; n++) ali.sayVoice(audio)
    await vi.waitFor(() => expect(ali.refused()).toHaveLength(1))
    expect(ali.refused()[0]).toMatchObject({ text: '', retryAfter: 10_000 })
    expect(ali.texts()).toHaveLength(2)
  })
})

describe('names', () => {
  /** Makes every random pick the same, so that everyone would get the same name. */
  function alwaysPickTheSame() {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0)
    onTestFinished(() => random.mockRestore())
  }

  test('are two words, with a number once ten picks were taken', async () => {
    alwaysPickTheSame()
    const roomId = await createRoom()
    const first = (await join(roomId)).welcome.name
    expect(first).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/)
    expect((await join(roomId)).welcome.name).toBe(`${first} 11`)
    expect((await join(roomId)).welcome.name).toBe(`${first} 12`)

    // Only names in the same room count as taken
    expect((await join(await createRoom())).welcome.name).toBe(first)
  })

  test('of people who left stay on their messages and are not given to anyone else', async () => {
    alwaysPickTheSame()
    const roomId = await createRoom()
    const ali = await join(roomId, 'ali')
    const sara = await join(roomId)
    await say(ali, 'bye')
    ali.socket.close()
    await vi.waitFor(() => expect(sara.people()).toBe(1))

    const { welcome } = await join(roomId)
    expect(welcome.messages).toMatchObject([{ text: 'bye', senderName: ali.welcome.name }])
    expect([ali.welcome.name, sara.welcome.name]).not.toContain(welcome.name)
    expect((await join(roomId, 'ali')).welcome.name).toBe(ali.welcome.name)
  })

  test('are shared by two tabs with the same key, even when both open at once', async () => {
    const roomId = await createRoom()
    const [tab, otherTab] = await Promise.all([join(roomId, 'ali'), join(roomId, 'ali')])
    expect(otherTab.welcome.name).toBe(tab.welcome.name)
    for (const person of [tab, otherTab]) {
      expect((await say(person, 'hi')).message.senderName).toBe(tab.welcome.name)
    }
  })

  test('survive hibernation', async () => {
    const roomId = await createRoom()
    const ali = await join(roomId, 'ali')
    await evictDurableObject(stubOf(roomId))
    expect((await say(ali, 'still me')).message.senderName).toBe(ali.welcome.name)

    await evictDurableObject(stubOf(roomId))
    expect((await join(roomId, 'ali')).welcome.name).toBe(ali.welcome.name)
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
    expect(welcome.name).toBe(before.welcome.name)
    expect(welcome.messages).toMatchObject([{ text: 'mine', senderId: welcome.senderId }])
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
      const tables = storage.sql.exec(
        "SELECT name FROM sqlite_master WHERE name IN ('messages', 'people')",
      )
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

  test('a room ends at once when the last person leaves', async () => {
    const roomId = await createRoom()
    const [ali, sara] = [await join(roomId), await join(roomId)]
    await say(ali, 'bye')
    ali.socket.close(LEFT_CODE)
    await vi.waitFor(() => expect(sara.people()).toBe(1))
    await say(sara, 'still here')

    sara.socket.close(LEFT_CODE)
    await vi.waitFor(async () => expect(await alarmOf(roomId)).toBeNull())
    await expectDeleted(roomId, [])
  })

  test('a room waits 1 minute for the last person after a refresh or a lost network', async () => {
    const roomId = await createRoom()
    const ali = await join(roomId, 'ali')
    setMinute(1)
    await say(ali, 'one moment')
    ali.socket.close()
    await vi.waitFor(async () => expect(await alarmOf(roomId)).toBe(START + 2 * MINUTE))

    const back = await join(roomId, 'ali')
    expect(back.welcome).toMatchObject({
      messages: [{ text: 'one moment' }],
      expiresAt: START + 6 * MINUTE,
    })
    setMinute(2)
    await fireAlarm(roomId)
    expect(await alarmOf(roomId)).toBe(START + 6 * MINUTE)

    back.socket.close()
    await vi.waitFor(async () => expect(await alarmOf(roomId)).toBe(START + 3 * MINUTE))
    setMinute(3)
    await fireAlarm(roomId)
    await expectDeleted(roomId, [])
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

    setMinute(9)
    await fireAlarm(roomId)
    await expectDeleted(roomId, [ali, sara])
  })

  test('an alarm that goes off early leaves the room alone and is set again', async () => {
    const roomId = await createRoom()
    const ali = await join(roomId)
    setMinute(4)
    await say(ali, 'just in time')
    // Moving the alarm for every message would cost a database write each time
    expect(await alarmOf(roomId)).toBe(START + 5 * MINUTE)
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
    await fireAlarm(roomId)
    expect(await alarmOf(roomId)).toBe(START + 60 * MINUTE)

    setMinute(60)
    await fireAlarm(roomId)
    await expectDeleted(roomId, [ali])
  })

  test('a room takes 500 messages, and one more ends it for everyone', async () => {
    const roomId = await createRoom()
    await runInDurableObject(stubOf(roomId), (_, { storage }) => {
      for (let n = 1; n < MAX_ROOM_MESSAGES; n++) {
        storage.sql.exec(
          'INSERT INTO messages (senderId, senderName, text, sentAt) VALUES (?, ?, ?, ?)',
          'a',
          'Sleepy Panda',
          `${n}`,
          START,
        )
      }
    })
    const [ali, sara] = [await join(roomId), await join(roomId)]
    ali.sayVoice('data:audio/webm;base64,AAAA')
    await vi.waitFor(() => expect(sara.texts()).toEqual(['']))
    const late = await join(roomId)
    expect(late.welcome.messages.map(({ id }: ChatMessage) => id)).toEqual(
      Array.from({ length: MAX_ROOM_MESSAGES }, (_, index) => index + 1),
    )

    // Several at once: only the first finds the room open
    for (const person of [ali, sara, late]) person.say('too much')
    await expectDeleted(roomId, [ali, sara, late])
    for (const person of [ali, sara, late]) {
      expect(person.toldFull()).toBe(true)
      expect(person.texts()).not.toContain('too much')
    }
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

  test('someone who reconnects does not end up in a new room with the same name', async () => {
    const roomId = await createRoom({ name: 'reused' })
    const { createdAt } = (await join(roomId, 'ali')).welcome
    const reconnect = () => connect(roomId, `ali&createdAt=${createdAt}`)
    const back = await reconnect()
    await vi.waitFor(() => expect(back.welcomes()).toHaveLength(1))

    setMinute(5)
    await fireAlarm(roomId)
    await createRoom({ name: 'reused' })
    const late = await reconnect()
    await vi.waitFor(() => expect(late.closeCode()).toBe(ROOM_ENDED_CODE))
    expect(late.welcomes()).toEqual([])
    await join(roomId, 'ali')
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

describe('message limits', () => {
  test('the 11th message in 10 seconds is refused, not saved and not shown', async () => {
    const roomId = await createRoom()
    const [spammer, sara] = [await join(roomId), await join(roomId)]
    setMinute(1)
    await flood(spammer, 10)
    expect(spammer.refused()).toEqual([])

    setMinute(2)
    await flood(spammer, 12)
    expect(spammer.refused().map(({ text }) => text)).toEqual(['spam 11', 'spam 12'])

    // Others may still write, and never see the refused messages
    await say(sara, 'hello')
    expect(sara.texts()).toHaveLength(21)
    expect(sara.texts()).not.toContain('spam 11')
    expect(sara.refused()).toEqual([])
    expect((await join(roomId)).welcome.messages).toHaveLength(21)
  })

  test('the sender is told how long to wait, and can write again after that', async () => {
    const ali = await join(await createRoom())
    await say(ali, 'first')
    vi.setSystemTime(START + 4_000)
    await flood(ali, 10)
    // The first message is 10 seconds old in 6 seconds
    expect(ali.refused()).toMatchObject([{ text: 'spam 10', retryAfter: 6_000 }])

    vi.setSystemTime(START + 9_999)
    await flood(ali, 1)
    expect(ali.refused().at(-1)).toMatchObject({ retryAfter: 1 })

    // Refused messages do not count, and only one place is free again
    vi.setSystemTime(START + 10_000)
    await say(ali, 'back')
    await flood(ali, 1)
    expect(ali.refused().at(-1)).toMatchObject({ retryAfter: 4_000 })
  })

  test('refused messages do not keep the room alive', async () => {
    const roomId = await createRoom()
    const ali = await join(roomId)
    await flood(ali, 10)
    vi.setSystemTime(START + 5_000)
    await flood(ali, 1)
    expect((await join(roomId)).welcome.expiresAt).toBe(START + 5 * MINUTE)
  })

  test('a refresh or a second tab does not reset the limit', async () => {
    const roomId = await createRoom()
    const before = await join(roomId, 'ali')
    await flood(before, 10)

    const secondTab = await join(roomId, 'ali')
    await flood(secondTab, 1)
    expect(secondTab.refused()).toHaveLength(1)

    before.socket.close()
    secondTab.socket.close()
    const refreshed = await join(roomId, 'ali')
    await flood(refreshed, 1)
    expect(refreshed.refused()).toHaveLength(1)
  })

  test('the whole room can send 100 in 10 seconds, however many senders there are', async () => {
    const roomId = await createRoom()
    for (let n = 0; n < 10; n++) {
      const sender = await join(roomId)
      await flood(sender, 10)
      expect(sender.refused()).toEqual([])
    }
    const newcomer = await join(roomId)
    await flood(newcomer, 1)
    expect(newcomer.refused()).toMatchObject([{ text: 'spam 1', retryAfter: 10_000 }])

    // Another room is not affected
    await say(await join(await createRoom()), 'quiet here')

    vi.setSystemTime(START + 10_000)
    await say(newcomer, 'my turn')
  })
})

describe('message limit per IP address', () => {
  beforeEach(() => freshPeriod(10))

  /** Joins as several people from one address and sends 50 messages, which uses up its limit. */
  async function useUp(ip: string, roomId: string) {
    for (let n = 0; n < 5; n++) {
      const sender = await join(roomId, undefined, ip)
      await flood(sender, 10)
      expect(sender.refused()).toEqual([])
    }
  }

  test('one address can send 50 in 10 seconds in all rooms together', async () => {
    const [first, second] = [await createRoom(), await createRoom()]
    await useUp('198.51.100.1', first)

    for (const roomId of [first, second]) {
      const newcomer = await join(roomId, undefined, '198.51.100.1')
      await flood(newcomer, 1)
      expect(newcomer.refused()).toEqual([
        { type: 'rate-limited', text: 'spam 1', retryAfter: 10_000 },
      ])
    }
    expect((await join(first)).welcome.messages).toHaveLength(50)
    expect((await join(second)).welcome.messages).toEqual([])
  })

  test('someone else in the same room can still write', async () => {
    const roomId = await createRoom()
    await useUp('198.51.100.2', roomId)
    const sara = await join(roomId, undefined, '198.51.100.3')
    await flood(sara, 10)
    expect(sara.refused()).toEqual([])
  })

  test('nor can one address block the others by flooding through many connections', async () => {
    const roomId = await createRoom()
    const sara = await join(roomId, undefined, '198.51.100.4')
    const spammers = await Promise.all(
      Array.from({ length: 20 }, () => join(roomId, undefined, '203.0.113.4')),
    )
    // The local limiter answers at once. A real one takes a moment, with many messages waiting.
    const limit = env.MESSAGE_LIMIT.limit.bind(env.MESSAGE_LIMIT)
    const slowLimit = vi.spyOn(env.MESSAGE_LIMIT, 'limit').mockImplementation(async (options) => {
      await new Promise((resolve) => setTimeout(resolve, 10))
      return limit(options)
    })
    onTestFinished(() => slowLimit.mockRestore())

    for (const spammer of spammers) for (let n = 0; n < 10; n++) spammer.say('spam')
    await flood(sara, 5)
    expect(sara.refused()).toEqual([])
  })

  test('changing address inside one IPv6 network does not help', async () => {
    const roomId = await createRoom()
    await useUp('2001:db8:5:6::1', roomId)
    const same = await join(roomId, undefined, '2001:db8:5:6:a:b:c:d')
    await flood(same, 1)
    expect(same.refused()).toHaveLength(1)
  })

  test('is still counted after the room hibernates', async () => {
    const roomId = await createRoom()
    const quiet = await join(roomId, undefined, '198.51.100.5')
    await useUp('198.51.100.5', roomId)
    await evictDurableObject(stubOf(roomId))
    await flood(quiet, 1)
    expect(quiet.refused()).toHaveLength(1)
  })

  test('one address gets at most half of a room, even if the limiter lets more through', async () => {
    const generousLimit = vi.spyOn(env.MESSAGE_LIMIT, 'limit').mockResolvedValue({ success: true })
    onTestFinished(() => generousLimit.mockRestore())

    const roomId = await createRoom()
    await useUp('198.51.100.7', roomId)
    vi.setSystemTime(START + 4_000)
    const newcomer = await join(roomId, undefined, '198.51.100.7')
    await flood(newcomer, 1)
    expect(newcomer.refused()).toMatchObject([{ text: 'spam 1', retryAfter: 6_000 }])

    // The other half is still there for everyone else
    await useUp('198.51.100.8', roomId)

    vi.setSystemTime(START + 10_000)
    await say(newcomer, 'my turn')
  })

  test('messages sent at once keep their order', async () => {
    const roomId = await createRoom()
    const ali = await join(roomId, undefined, '198.51.100.6')
    await flood(ali, 10)
    const { welcome } = await join(roomId)
    expect(welcome.messages.map(({ text }) => text)).toEqual(
      Array.from({ length: 10 }, (_, index) => `spam ${index + 1}`),
    )
  })
})

describe('floods of invalid messages', () => {
  beforeEach(() => freshPeriod(10))

  const guardOf = (ip: string) => exports.FloodGuard.getByName(ip)

  /** Joins, sends 30 invalid messages at once and waits for the disconnect. Uses little of the IP's own limit. */
  async function floodInvalid(roomId: string, ip: string) {
    const bot = await join(roomId, undefined, ip)
    for (let n = 1; n <= 30; n++) bot.socket.send('junk')
    await vi.waitFor(() => expect(bot.closeCode()).toBe(FLOOD_CODE))
  }

  test('disconnect the sender, and only the sender', async () => {
    const roomId = await createRoom()
    const sara = await join(roomId)
    await floodInvalid(roomId, '198.51.100.20')
    await say(sara, 'hello')
    expect(sara.texts()).toEqual(['hello'])
  })

  test('count together with valid messages', async () => {
    const ali = await join(await createRoom())
    await flood(ali, 9)
    ali.socket.send('junk')
    await flood(ali, 1)
    expect(ali.refused()).toHaveLength(1)
    expect(ali.closeCode()).toBeUndefined()
    ali.socket.send('junk')
    await vi.waitFor(() => expect(ali.closeCode()).toBe(FLOOD_CODE))
  })

  test('three times block the address in every room for 10 minutes', async () => {
    const ip = '198.51.100.21'
    const [first, second] = [await createRoom(), await createRoom()]
    const neighbour = await join(second, undefined, ip)
    await floodInvalid(first, ip)
    await floodInvalid(second, ip)
    // One disconnect is one strike, however many messages were on their way
    await join(first, undefined, ip)
    await floodInvalid(first, ip)
    await vi.waitFor(async () => expect(await guardOf(ip).blockedFor()).toBe(10 * MINUTE))

    setMinute(1)
    const blocked = await connect(second, undefined, ip)
    await vi.waitFor(() => expect(blocked.closeCode()).toBe(BLOCKED_CODE))
    expect(blocked.closeReason()).toBe(`${9 * MINUTE}`)
    expect(blocked.welcomes()).toEqual([])
    // Others can join, and people who were in a room already stay there
    await join(second, undefined, '198.51.100.22')
    await say(neighbour, 'still here')

    setMinute(10)
    await join(await createRoom(), undefined, ip)
    await runDurableObjectAlarm(guardOf(ip))
    await runInDurableObject(guardOf(ip), (_, { storage }) => {
      expect([...storage.kv.list()]).toEqual([])
    })
  })

  test('never include valid messages that are sent too fast', async () => {
    const ip = '198.51.100.23'
    const ali = await join(await createRoom(), undefined, ip)
    await flood(ali, 45)
    expect(ali.refused()).toHaveLength(35)
    expect(ali.closeCode()).toBeUndefined()
    await runInDurableObject(guardOf(ip), (_, { storage }) => {
      expect([...storage.kv.list()]).toEqual([])
    })
  })

  test('from a script that ignores the close restart the room, and nothing is lost', async () => {
    const roomId = await createRoom()
    const sara = await join(roomId, 'sara')
    await say(sara, 'hello')
    const bot = await join(roomId, undefined, '198.51.100.24')
    for (let n = 1; n <= 1100; n++) bot.socket.send('junk')
    await vi.waitFor(() => expect(sara.closeCode()).toBe(1006))

    const { welcome } = await join(roomId, 'sara')
    expect(welcome.name).toBe(sara.welcome.name)
    expect(welcome.messages.map(({ text }) => text)).toEqual(['hello'])
    await vi.waitFor(async () => {
      const list = await (await exports.default.fetch(url(''))).json<OpenRoom[]>()
      expect(list).toContainEqual({ roomId, isPrivate: false })
    })
  })

  test('on the list of open rooms disconnect at the first one', async () => {
    const response = await exports.default.fetch(url(''), { headers: { Upgrade: 'websocket' } })
    const socket = response.webSocket!
    const closed = new Promise<number>((resolve) =>
      socket.addEventListener('close', ({ code }) => resolve(code)),
    )
    socket.accept()
    sockets.push(socket)
    socket.send('junk')
    expect(await closed).toBe(FLOOD_CODE)
  })
})

describe('room creation limit', () => {
  beforeEach(() => freshPeriod(60))

  // The limiter counts in real time and approximately, so these do not expect an exact number
  const create = (ip: string) =>
    exports.default.fetch(url(''), { method: 'POST', headers: { 'CF-Connecting-IP': ip } })

  async function createUntilRefused(ip: string) {
    for (let created = 0; created <= 20; created++) {
      const response = await create(ip)
      if (response.status !== 201) return { created, response }
    }
    throw new Error('Created 21 rooms without being refused')
  }

  test('one address is refused after about 10 rooms, others are not', async () => {
    const { created, response } = await createUntilRefused('203.0.113.1')
    expect(created).toBeGreaterThanOrEqual(10)
    expect(response.status).toBe(429)
    expect(response.headers.get('Retry-After')).toBe('60')
    expect((await create('203.0.113.2')).status).toBe(201)
  })

  test('changing address inside one IPv6 network does not help', async () => {
    await createUntilRefused('2001:db8:1:2:aaaa::1')
    expect((await create('2001:db8:1:2:bbbb::2')).status).toBe(429)
    expect((await create('2001:db8:1:3:aaaa::1')).status).toBe(201)
  })

  test('nor when the address is written in its short form', async () => {
    // Both are in 2001:db8:0:0::/64
    await createUntilRefused('2001:db8::a:b:c:1')
    expect((await create('2001:db8::d:e:f:2')).status).toBe(429)
  })
})

describe('join limit', () => {
  beforeEach(() => freshPeriod(60))

  const tryJoin = (roomId: string, ip: string) =>
    exports.default.fetch(url(`/${roomId}`), {
      headers: { Upgrade: 'websocket', 'CF-Connecting-IP': ip },
    })

  test('one address is refused after about 60 joins, others are not', async () => {
    const roomId = await createRoom()
    // Trying unknown rooms counts too, so room IDs cannot be guessed quickly
    let joins = 0
    while (joins <= 120 && (await tryJoin('0000000000', '192.0.2.1')).status === 101) joins++
    expect(joins).toBeGreaterThanOrEqual(60)
    expect(joins).toBeLessThanOrEqual(120)

    const refused = await tryJoin(roomId, '192.0.2.1')
    expect(refused.status).toBe(429)
    expect(refused.headers.get('Retry-After')).toBe('60')
    await join(roomId, undefined, '192.0.2.2')
  })
})

describe('private key length', () => {
  const connectWith = async (key: string) =>
    exports.default.fetch(url(`/${await createRoom()}?_pk=${encodeURIComponent(key)}`), {
      headers: { Upgrade: 'websocket' },
    })

  test('the longest allowed key connects', async () => {
    await join(await createRoom(), 'k'.repeat(MAX_KEY_LENGTH))
  })

  test('a longer key gets a 400 without a stack trace', async () => {
    const response = await connectWith('k'.repeat(MAX_KEY_LENGTH + 1))
    expect(response.status).toBe(400)
    expect(await response.text()).toBe('_pk is too long')
  })

  // The platform counts bytes, and one of these letters is two
  test('a key that is only too long in bytes gets the same 400', async () => {
    const response = await connectWith('é'.repeat(MAX_KEY_LENGTH))
    expect(response.status).toBe(400)
  })
})
