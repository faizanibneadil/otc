import { env } from 'cloudflare:workers'
import { type Connection, type ConnectionContext, Server, type WSMessage } from 'partyserver'
import { randomName } from '@/rooms/names.server'
import { isWithinLimit, networkOf } from '@/rooms/network.server'
import {
  type ChatMessage,
  parseClientEvent,
  ROOM_ENDED_CODE,
  type ServerEvent,
} from '@/rooms/protocol'

const MINUTE = 60_000
const IDLE_LIMIT = 5 * MINUTE
const MAX_LIFETIME = 60 * MINUTE

// shortcut: people who join see only the latest messages, add paging if rooms get busier than this
const HISTORY_LIMIT = 500

// Messages allowed in this room in any 10 seconds. A network is one IP address: it gets half of the
// room, so someone posing as many senders cannot keep the others from writing.
const RATE_PERIOD = 10_000
const SENDER_LIMIT = 10
const NETWORK_LIMIT = 50
const ROOM_LIMIT = 100
/** A voice message counts as this many, because everyone in the room has to download it. */
const VOICE_COST = 5

type StoredMessage = Omit<ChatMessage, 'voice'>
type Participant = { senderId: string; name: string; network?: string }
type Send = Omit<Participant, 'name'> & { sentAt: number }

/**
 * One chat room. It exists from `create()` until its alarm fires, which deletes everything:
 * 5 minutes after the last message, and never later than 1 hour after creation.
 */
export class ChatRoom extends Server {
  static options = { hibernate: true }

  /**
   * Messages of the last 10 seconds. Memory is enough: a room only hibernates after 10 quiet
   * seconds, and by then the list would be empty anyway.
   */
  private recentSends: Send[] = []

  /** Called by the Worker, once per room, before anyone joins. */
  async create() {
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
    await this.ctx.storage.setAlarm(createdAt + IDLE_LIMIT)
  }

  async fetch(request: Request) {
    return this.expiresAt ? super.fetch(request) : roomEndedResponse()
  }

  async onStart() {
    // A socket can report its close after the room is deleted. That restarts the room, and
    // PartyServer stores the room name again just before this runs.
    if (!this.expiresAt) await this.ctx.storage.deleteAll()
  }

  async onConnect(connection: Connection<Participant>, { request }: ConnectionContext) {
    const senderId = await publicId(connection.id)

    const { expiresAt } = this
    if (!expiresAt) return endConnection(connection)

    const name = this.nameOf(senderId)
    connection.setState({ senderId, name, network: networkOf(request) })
    send(connection, {
      type: 'welcome',
      senderId,
      name,
      messages: this.recentMessages(),
      expiresAt,
      now: Date.now(),
    })
    this.announcePeopleCount()
  }

  async onMessage(connection: Connection<Participant>, data: WSMessage) {
    if (!connection.state) return endConnection(connection)

    const event = parseClientEvent(data)
    if (!event) return

    const retryAfter = await this.takeSendSlot(
      connection.state,
      event.type === 'voice' ? VOICE_COST : 1,
    )
    // A voice message is saved without its audio, so that the history shows that there was one
    const text = event.type === 'voice' ? '' : event.text
    if (retryAfter > 0) {
      return send(connection, { type: 'rate-limited', text, retryAfter })
    }
    if (!this.expiresAt) return endConnection(connection)

    const message: ChatMessage = this.saveMessage(connection.state, text)
    if (event.type === 'voice') message.voice = event.voice
    this.announce({ type: 'message', message, expiresAt: this.expiresAt })
  }

  onClose() {
    this.announcePeopleCount()
  }

  onError(connection: Connection, error: unknown) {
    console.error('Room connection failed', error)
    connection.close(1011)
    this.announcePeopleCount()
  }

  async onAlarm() {
    const { expiresAt } = this
    // Messages extend the room without moving the alarm, which saves a database write for each one
    if (expiresAt && expiresAt > Date.now()) return this.ctx.storage.setAlarm(expiresAt)

    await this.ctx.storage.deleteAll()
    for (const connection of this.getConnections()) endConnection(connection)
  }

  /** Undefined when the room was never created or has ended. */
  private get expiresAt() {
    const createdAt = this.ctx.storage.kv.get<number>('createdAt')
    if (!createdAt) return undefined

    const [lastMessage] = this.ctx.storage.sql.exec<{ sentAt: number }>(
      'SELECT sentAt FROM messages ORDER BY id DESC LIMIT 1',
    )
    const lastActivityAt = lastMessage?.sentAt ?? createdAt
    return Math.min(lastActivityAt + IDLE_LIMIT, createdAt + MAX_LIFETIME)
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

  /** The name this person already has in the room, or a new one that nobody else had in it. */
  private nameOf(senderId: string) {
    const [person] = this.ctx.storage.sql.exec<{ name: string }>(
      'SELECT name FROM people WHERE senderId = ?',
      senderId,
    )
    if (person) return person.name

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

  private recentMessages() {
    return this.ctx.storage.sql
      .exec<StoredMessage>('SELECT * FROM messages ORDER BY id DESC LIMIT ?', HISTORY_LIMIT)
      .toArray()
      .reverse()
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

/**
 * Accepts the socket only to close it, because browsers hide the status of a refused one.
 * A close from `onConnect` would reach the browser about 10 seconds late.
 */
function roomEndedResponse() {
  const { 0: client, 1: server } = new WebSocketPair()
  server.accept()
  server.close(ROOM_ENDED_CODE, 'Room ended')
  return new Response(null, { status: 101, webSocket: client })
}

/** Connection IDs are chosen by the client, so sharing them would let others pose as the sender. */
async function publicId(connectionId: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(connectionId))
  return Array.from(new Uint8Array(hash, 0, 8), (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  )
}
