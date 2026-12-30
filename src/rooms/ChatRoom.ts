import { env } from 'cloudflare:workers'
import { type Connection, type ConnectionContext, Server, type WSMessage } from 'partyserver'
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

// Messages allowed in any 10 seconds. One internet connection can send 50 in all its rooms together
// (cloudflare.config.ts), so someone posing as many senders cannot use up a room's limit alone.
const RATE_PERIOD = 10_000
const SENDER_LIMIT = 10
const ROOM_LIMIT = 100

type Participant = { senderId: string; network?: string }
type Send = { senderId: string; sentAt: number }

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
        text TEXT NOT NULL,
        sentAt INTEGER NOT NULL
      )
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

    connection.setState({ senderId, network: networkOf(request) })
    send(connection, {
      type: 'welcome',
      senderId,
      messages: this.recentMessages(),
      expiresAt,
    })
    this.announcePeopleCount()
  }

  async onMessage(connection: Connection<Participant>, data: WSMessage) {
    if (!connection.state) return endConnection(connection)

    const event = parseClientEvent(data)
    if (!event) return

    const { senderId, network } = connection.state
    const retryAfter = await this.takeSendSlot(senderId, network)
    if (retryAfter > 0) {
      return send(connection, { type: 'rate-limited', text: event.text, retryAfter })
    }
    if (!this.expiresAt) return endConnection(connection)

    const message = this.saveMessage(senderId, event.text)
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

  /** Counts one message towards the limits. Returns 0, or the milliseconds to wait if it is refused. */
  private async takeSendSlot(senderId: string, network?: string) {
    const now = Date.now()
    const wait = this.rateLimitWait(senderId, now)
    if (wait > 0) return wait

    // Counted before the check below finishes, so messages sent all at once cannot slip through
    const sending = { senderId, sentAt: now }
    this.recentSends.push(sending)
    if (await isWithinLimit(env.MESSAGE_LIMIT, network)) return 0

    this.recentSends = this.recentSends.filter((sent) => sent !== sending)
    return RATE_PERIOD
  }

  private rateLimitWait(senderId: string, now: number) {
    this.recentSends = this.recentSends.filter(({ sentAt }) => sentAt > now - RATE_PERIOD)
    const ownSends = this.recentSends.filter((sent) => sent.senderId === senderId)

    // A full limit frees up when its oldest message is 10 seconds old
    const oldestOwn = ownSends.at(-SENDER_LIMIT)
    const oldestInRoom = this.recentSends.at(-ROOM_LIMIT)
    const blockedUntil = Math.max(oldestOwn?.sentAt ?? 0, oldestInRoom?.sentAt ?? 0) + RATE_PERIOD
    return Math.max(0, blockedUntil - now)
  }

  private saveMessage(senderId: string, text: string) {
    return this.ctx.storage.sql
      .exec<ChatMessage>(
        'INSERT INTO messages (senderId, text, sentAt) VALUES (?, ?, ?) RETURNING *',
        senderId,
        text,
        Date.now(),
      )
      .one()
  }

  private recentMessages() {
    return this.ctx.storage.sql
      .exec<ChatMessage>('SELECT * FROM messages ORDER BY id DESC LIMIT ?', HISTORY_LIMIT)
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
