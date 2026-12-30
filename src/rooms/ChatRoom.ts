import { type Connection, Server, type WSMessage } from 'partyserver'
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

type RoomLife = { createdAt: number; expiresAt: number }
type Participant = { senderId: string }

/**
 * One chat room. It exists from `create()` until its alarm fires, which deletes everything:
 * 5 minutes after the last message, and never later than 1 hour after creation.
 */
export class ChatRoom extends Server {
  static options = { hibernate: true }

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
    const now = Date.now()
    await this.keepAlive(now, now)
  }

  async fetch(request: Request) {
    return this.life ? super.fetch(request) : roomEndedResponse()
  }

  async onStart() {
    // A socket can report its close after the room is deleted. That restarts the room, and
    // PartyServer stores the room name again just before this runs.
    if (!this.life) await this.ctx.storage.deleteAll()
  }

  async onConnect(connection: Connection<Participant>) {
    const senderId = await publicId(connection.id)

    const { life } = this
    if (!life) return endConnection(connection)

    connection.setState({ senderId })
    send(connection, {
      type: 'welcome',
      senderId,
      messages: this.recentMessages(),
      expiresAt: life.expiresAt,
      now: Date.now(),
    })
    this.announcePeopleCount()
  }

  async onMessage(connection: Connection<Participant>, data: WSMessage) {
    const { life } = this
    if (!life || !connection.state) return endConnection(connection)

    const event = parseClientEvent(data)
    if (!event) return

    const message = this.saveMessage(connection.state.senderId, event.text)
    const expiresAt = await this.keepAlive(life.createdAt, message.sentAt)
    this.announce({ type: 'message', message, expiresAt })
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
    const { life } = this
    // A message can arrive just as the alarm fires and extend the room
    if (life && life.expiresAt > Date.now()) {
      return this.ctx.storage.setAlarm(life.expiresAt)
    }

    await this.ctx.storage.deleteAll()
    for (const connection of this.getConnections()) endConnection(connection)
  }

  /** Undefined when the room was never created or has ended. */
  private get life() {
    return this.ctx.storage.kv.get<RoomLife>('life')
  }

  private async keepAlive(createdAt: number, lastActivityAt: number) {
    const expiresAt = Math.min(lastActivityAt + IDLE_LIMIT, createdAt + MAX_LIFETIME)
    this.ctx.storage.kv.put<RoomLife>('life', { createdAt, expiresAt })
    await this.ctx.storage.setAlarm(expiresAt)
    return expiresAt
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
