import { env } from 'cloudflare:workers'
import { type Connection, type ConnectionContext, Server, type WSMessage } from 'partyserver'
import { randomName } from '@/rooms/names.server'
import { isWithinLimit, LATE_MESSAGE_LIMIT, networkOf, refusal } from '@/rooms/network.server'
import {
  type ChatMessage,
  FLOOD_CODE,
  isPin,
  LEFT_CODE,
  MAX_ROOM_MESSAGES,
  parseClientEvent,
  PIN_NEEDED_CODE,
  ROOM_ENDED_CODE,
  type ServerEvent,
  TOO_MANY_PINS_CODE,
} from '@/rooms/protocol'
import { getFloodGuard, getLobby } from '@/rooms/rooms.server'

const MINUTE = 60_000
const IDLE_LIMIT = 5 * MINUTE
export const MAX_LIFETIME = 60 * MINUTE

/** How long an empty room waits when nobody left on purpose: a refresh or a lost network looks the same. */
const EMPTY_LIMIT = MINUTE

// Messages allowed in this room in any 10 seconds. A network is one IP address: it gets half of the
// room, so someone posing as many senders cannot keep the others from writing.
const RATE_PERIOD = 10_000
const SENDER_LIMIT = 10
const NETWORK_LIMIT = 50
const ROOM_LIMIT = 100
/** A voice message counts as this many, because everyone in the room has to download it. */
const VOICE_COST = 5

// Wrong PINs allowed before a wait. A visitor is one browser tab, which a new tab or a script gets
// around, so their network has a limit too. It is higher, because people on one WiFi share it.
const PIN_WAIT = 10 * MINUTE
const VISITOR_PIN_LIMIT = 4
const NETWORK_PIN_LIMIT = 12
// In the room's whole life, or many networks together could try all million PINs
const ROOM_PIN_LIMIT = 1000

type StoredMessage = Omit<ChatMessage, 'voice'>
type Participant = { senderId: string; name: string; network?: string }
type Send = { senderId: string; network?: string; sentAt: number }
/** `pins` has what a visitor typed. */
type WrongPins = { count: number; lastAt: number; pins?: string[] }

/**
 * One chat room. It exists from `create()` until `end()`, which deletes everything: when the last
 * person leaves, 5 minutes after the last message, when someone writes more than the 500 messages it
 * can have, and never later than 1 hour after creation.
 */
export class ChatRoom extends Server {
  static options = { hibernate: true }

  /**
   * Messages of the last 10 seconds. Memory is enough: a room only hibernates after 10 quiet
   * seconds, and by then the list would be empty anyway.
   */
  private recentSends: Send[] = []

  private lateMessages = 0

  /** The last change to the home page's list, so that the next one waits for it. */
  private listing: Promise<unknown> = Promise.resolve()

  /** Called by the Worker before anyone joins. False if the room is open already. */
  async create(pin?: string) {
    if (this.expiresAt) return false

    this.ctx.storage.sql.exec(`
      CREATE TABLE messages (
        id INTEGER PRIMARY KEY,
        senderId TEXT NOT NULL,
        senderName TEXT NOT NULL,
        text TEXT NOT NULL,
        sentAt INTEGER NOT NULL
      );
      CREATE TABLE people (
        name TEXT PRIMARY KEY,
        senderId TEXT NOT NULL UNIQUE
      ) WITHOUT ROWID
    `)
    const createdAt = Date.now()
    this.ctx.storage.kv.put('createdAt', createdAt)
    if (pin) this.ctx.storage.kv.put('pin', pin)
    // Nobody is in it yet
    this.ctx.storage.kv.put('emptyUntil', createdAt + IDLE_LIMIT)
    await this.ctx.storage.setAlarm(createdAt + IDLE_LIMIT)
    return true
  }

  async fetch(request: Request) {
    const createdAt = this.ctx.storage.kv.get<number>('createdAt')
    // Set when reconnecting: another room can have taken the name meanwhile
    const joinedAt = new URL(request.url).searchParams.get('createdAt')
    const isOpen = this.expiresAt && (!joinedAt || Number(joinedAt) === createdAt)
    const refused = isOpen ? await this.checkPin(request) : refusal(ROOM_ENDED_CODE)
    return refused ?? super.fetch(request)
  }

  async onStart() {
    // A socket can report its close after the room is deleted. That restarts the room, and
    // PartyServer stores the room name again just before this runs.
    if (!this.expiresAt) await this.ctx.storage.deleteAll()
  }

  async onConnect(connection: Connection<Participant>, { request }: ConnectionContext) {
    const senderId = await publicId(connection.id)

    if (!this.expiresAt) return endConnection(connection)
    // Gone already, and `onClose` has run
    if (connection.readyState !== WebSocket.OPEN) return

    if (this.ctx.storage.kv.delete('emptyUntil')) this.setListed(true)
    const name = this.nameOf(senderId)
    connection.setState({ senderId, name, network: networkOf(request) })
    // Before the welcome, whose history can take long to arrive: tells the browser that the join worked
    this.announcePeopleCount()
    send(connection, {
      type: 'welcome',
      senderId,
      name,
      pin: this.ctx.storage.kv.get('pin'),
      messages: this.allMessages(),
      createdAt: this.ctx.storage.kv.get('createdAt')!,
      expiresAt: this.expiresAt,
      now: Date.now(),
    })
  }

  async onMessage(connection: Connection<Participant>, data: WSMessage) {
    if (connection.readyState !== WebSocket.OPEN) return this.onLateMessage()
    if (!connection.state) return endConnection(connection)

    const event = parseClientEvent(data)
    const retryAfter = await this.takeSendSlot(
      connection.state,
      event?.type === 'voice' ? VOICE_COST : 1,
    )
    if (!event) return retryAfter > 0 ? this.disconnectFlooder(connection) : undefined

    // A voice message is saved without its audio, so that the history shows that there was one
    const text = event.type === 'voice' ? '' : event.text
    if (retryAfter > 0) {
      return send(connection, { type: 'rate-limited', text, retryAfter })
    }
    if (!this.expiresAt) return endConnection(connection)
    // Not at the last message itself, or nobody could read it
    if (this.messageCount >= MAX_ROOM_MESSAGES) {
      this.announce({ type: 'full' })
      return this.end()
    }

    const message: ChatMessage = this.saveMessage(connection.state, text)
    if (event.type === 'voice') message.voice = event.voice
    this.announce({ type: 'message', message, expiresAt: this.expiresAt })
  }

  /** Only for invalid messages: the app never sends any, so people who just type fast cannot get here. */
  private async disconnectFlooder(connection: Connection<Participant>) {
    // Several messages can be refused at once, which is still one strike
    if (connection.readyState !== WebSocket.OPEN) return
    connection.close(FLOOD_CODE, 'Too many invalid messages')
    const network = connection.state?.network
    if (network) await getFloodGuard(network).addStrike()
  }

  private async onLateMessage() {
    if (++this.lateMessages !== LATE_MESSAGE_LIMIT) return
    // Nobody's `onClose` runs after a restart
    if (this.expiresAt) await this.expectReturn()
    await this.listing
    await this.ctx.storage.sync()
    this.ctx.abort('Cut off a connection that kept sending after it was closed')
  }

  onClose(_connection: Connection, code: number) {
    this.announcePeopleCount()
    return this.endIfEmpty(code === LEFT_CODE)
  }

  onError(connection: Connection, error: unknown) {
    console.error('Room connection failed', error)
    connection.close(1011)
    this.announcePeopleCount()
    return this.endIfEmpty(false)
  }

  async onAlarm() {
    const { expiresAt } = this
    // Messages extend the room without moving the alarm, which saves a database write for each one
    if (expiresAt && expiresAt > Date.now()) return this.ctx.storage.setAlarm(expiresAt)
    await this.end()
  }

  private async endIfEmpty(leftOnPurpose: boolean) {
    if (!this.expiresAt || [...this.getConnections()].length) return
    return leftOnPurpose ? this.end() : this.expectReturn()
  }

  /** Ends the room if nobody joins again soon. */
  private async expectReturn() {
    this.ctx.storage.kv.put('emptyUntil', Date.now() + EMPTY_LIMIT)
    this.setListed(false)
    await this.ctx.storage.setAlarm(this.expiresAt!)
  }

  private async end() {
    this.setListed(false)
    await this.ctx.storage.deleteAll()
    for (const connection of this.getConnections()) endConnection(connection)
  }

  /** The home page lists a room only while someone is in it. */
  private setListed(isListed: boolean) {
    const createdAt = this.ctx.storage.kv.get<number>('createdAt')
    if (!createdAt) return
    const isPrivate = Boolean(this.ctx.storage.kv.get('pin'))
    this.listing = this.listing
      .then(() =>
        isListed
          ? getLobby().add({ roomId: this.name, isPrivate }, createdAt)
          : getLobby().remove(this.name, createdAt),
      )
      .catch((error) => console.error('Room list was not updated', error))
    this.ctx.waitUntil(this.listing)
  }

  /** Undefined when the room was never created or has ended. */
  private get expiresAt() {
    const createdAt = this.ctx.storage.kv.get<number>('createdAt')
    if (!createdAt) return undefined

    const [lastMessage] = this.ctx.storage.sql.exec<{ sentAt: number }>(
      'SELECT sentAt FROM messages ORDER BY id DESC LIMIT 1',
    )
    const lastActivityAt = lastMessage?.sentAt ?? createdAt
    const emptyUntil = this.ctx.storage.kv.get<number>('emptyUntil') ?? Infinity
    return Math.min(lastActivityAt + IDLE_LIMIT, createdAt + MAX_LIFETIME, emptyUntil)
  }

  /** Returns the answer for someone who may not enter. People who were in already need no PIN again. */
  private async checkPin(request: Request) {
    const pin = this.ctx.storage.kv.get<string>('pin')
    if (!pin) return undefined

    const { searchParams } = new URL(request.url)
    const visitor = await publicId(searchParams.get('_pk') ?? '')
    if (this.knownName(visitor)) return undefined

    const network = networkOf(request)
    // Before looking at the PIN, or a right guess would still be let in
    const blocked = this.pinBlock(visitor, network)
    if (blocked) return blocked

    const typedPin = searchParams.get('pin')
    if (typedPin === pin) return undefined
    // No PIN, or not a possible one. And a browser that missed the answer sends the same PIN again,
    // which tells a guesser nothing new, so it counts once
    const wrongPins = this.wrongPinsFrom(visitor).pins ?? []
    if (!isPin(typedPin) || wrongPins.includes(typedPin)) return refusal(PIN_NEEDED_CODE)

    const { kv } = this.ctx.storage
    kv.put('wrongPins', (kv.get<number>('wrongPins') ?? 0) + 1)
    for (const from of [visitor, network]) {
      const { count, pins = [] } = this.wrongPinsFrom(from)
      kv.put(`wrongPins:${from}`, {
        count: count + 1,
        lastAt: Date.now(),
        // Not next to an IP address, which needs only the count
        pins: from === visitor ? [...pins, typedPin] : undefined,
      })
    }
    return this.pinBlock(visitor, network) ?? refusal(PIN_NEEDED_CODE)
  }

  /** The answer after too many wrong PINs, or undefined while another try is allowed. */
  private pinBlock(visitor: string, network: string | undefined) {
    const inRoom = this.ctx.storage.kv.get<number>('wrongPins') ?? 0
    if (inRoom >= ROOM_PIN_LIMIT) return refusal(TOO_MANY_PINS_CODE)

    const byVisitor = this.wrongPinsFrom(visitor)
    const byNetwork = this.wrongPinsFrom(network)
    const since = Math.max(
      byVisitor.count >= VISITOR_PIN_LIMIT ? byVisitor.lastAt : 0,
      byNetwork.count >= NETWORK_PIN_LIMIT ? byNetwork.lastAt : 0,
    )
    return since ? refusal(TOO_MANY_PINS_CODE, `${since + PIN_WAIT - Date.now()}`) : undefined
  }

  /** Starts over once the last wrong PIN is `PIN_WAIT` ago. Stored, because a quiet room loses its memory. */
  private wrongPinsFrom(from: string | undefined): WrongPins {
    const stored = this.ctx.storage.kv.get<WrongPins>(`wrongPins:${from}`)
    return stored && stored.lastAt + PIN_WAIT > Date.now() ? stored : { count: 0, lastAt: 0 }
  }

  /** Counts a message `cost` times towards the limits. Returns 0, or the milliseconds to wait if it is refused. */
  private async takeSendSlot({ senderId, network }: Participant, cost: number) {
    const now = Date.now()
    this.recentSends = this.recentSends.filter(({ sentAt }) => sentAt > now - RATE_PERIOD)
    const bySender = this.recentSends.filter((sent) => sent.senderId === senderId)
    const byNetwork = this.recentSends.filter((sent) => network && sent.network === network)
    const wait = Math.max(
      waitFor(bySender, SENDER_LIMIT - cost + 1, now),
      waitFor(byNetwork, NETWORK_LIMIT - cost + 1, now),
      waitFor(this.recentSends, ROOM_LIMIT - cost + 1, now),
    )
    if (wait > 0) return wait

    // Counted before the check below finishes, so messages sent all at once cannot slip through
    const sending = { senderId, network, sentAt: now }
    this.recentSends.push(...Array<Send>(cost).fill(sending))
    // The same network can be busy in other rooms too
    if (await isWithinLimit(env.MESSAGE_LIMIT, network)) return 0

    this.recentSends = this.recentSends.filter((sent) => sent !== sending)
    return RATE_PERIOD
  }

  /** Undefined for someone who has not been in the room yet. */
  private knownName(senderId: string) {
    const [person] = this.ctx.storage.sql.exec<{ name: string }>(
      'SELECT name FROM people WHERE senderId = ?',
      senderId,
    )
    return person?.name
  }

  /** The name this person already has in the room, or a new one that nobody else had in it. */
  private nameOf(senderId: string) {
    const known = this.knownName(senderId)
    if (known) return known

    for (let attempt = 1; ; attempt++) {
      // A number after ten taken names, so that a crowded room never runs out
      const name = attempt > 10 ? `${randomName()} ${attempt}` : randomName()
      const { rowsWritten } = this.ctx.storage.sql.exec(
        'INSERT OR IGNORE INTO people (name, senderId) VALUES (?, ?)',
        name,
        senderId,
      )
      if (rowsWritten > 0) return name
    }
  }

  private saveMessage({ senderId, name }: Participant, text: string) {
    return this.ctx.storage.sql
      .exec<StoredMessage>(
        'INSERT INTO messages (senderId, senderName, text, sentAt) VALUES (?, ?, ?, ?) RETURNING *',
        senderId,
        name,
        text,
        Date.now(),
      )
      .one()
  }

  /** The newest ID, because messages are numbered from 1 and never deleted one by one. */
  private get messageCount() {
    return (
      this.ctx.storage.sql
        .exec<{ count: number | null }>('SELECT MAX(id) AS count FROM messages')
        .one().count ?? 0
    )
  }

  private allMessages() {
    return this.ctx.storage.sql.exec<StoredMessage>('SELECT * FROM messages ORDER BY id').toArray()
  }

  private announcePeopleCount() {
    this.announce({ type: 'people', count: [...this.getConnections()].length })
  }

  private announce(event: ServerEvent) {
    this.broadcast(JSON.stringify(event))
  }
}

/** Milliseconds until one more message fits: a full limit frees up when its oldest one is 10 seconds old. */
function waitFor(sends: Send[], limit: number, now: number) {
  const oldest = sends.at(-limit)
  return oldest ? oldest.sentAt + RATE_PERIOD - now : 0
}

function send(connection: Connection, event: ServerEvent) {
  connection.send(JSON.stringify(event))
}

function endConnection(connection: Connection) {
  connection.close(ROOM_ENDED_CODE, 'Room ended')
}

/** Connection IDs are chosen by the client, so sharing them would let others pose as the sender. */
async function publicId(connectionId: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(connectionId))
  return Array.from(new Uint8Array(hash, 0, 8), (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  )
}
