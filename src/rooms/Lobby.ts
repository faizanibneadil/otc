import { type Connection, type ConnectionContext, Server } from 'partyserver'
import { MAX_LIFETIME } from '@/rooms/ChatRoom'
import { LATE_MESSAGE_LIMIT, networkOf, refusal } from '@/rooms/network.server'
import { BLOCKED_CODE, FLOOD_CODE, type OpenRoom } from '@/rooms/protocol'

// shortcut: the home page shows only the newest rooms, add paging or search if more are open at once
const LIST_LIMIT = 50

/** For an internet connection that kept sending after its socket was closed. */
const BLOCK_TIME = 10 * 60_000

/** The open rooms with someone inside, sent live to everyone on the home page. Rooms add and remove themselves. */
export class Lobby extends Server {
  static options = { hibernate: true }

  private lateMessages = 0

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env)
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS rooms (
        roomId TEXT PRIMARY KEY,
        isPrivate INTEGER NOT NULL,
        createdAt INTEGER NOT NULL
      ) WITHOUT ROWID
    `)
  }

  add({ roomId, isPrivate }: OpenRoom, createdAt: number) {
    const { sql } = this.ctx.storage
    // Rooms that ended without reaching `remove`
    sql.exec('DELETE FROM rooms WHERE createdAt <= ?', Date.now() - MAX_LIFETIME)
    sql.exec('INSERT OR REPLACE INTO rooms VALUES (?, ?, ?)', roomId, Number(isPrivate), createdAt)
    this.broadcast(JSON.stringify(this.list()))
  }

  /** `createdAt` keeps a new room listed that took the name of the one that just ended. */
  remove(roomId: string, createdAt: number) {
    this.ctx.storage.sql.exec(
      'DELETE FROM rooms WHERE roomId = ? AND createdAt = ?',
      roomId,
      createdAt,
    )
    this.broadcast(JSON.stringify(this.list()))
  }

  async fetch(request: Request) {
    const blockedAt = this.ctx.storage.kv.get<number>(`blocked:${networkOf(request)}`)
    if (blockedAt && blockedAt + BLOCK_TIME > Date.now()) return refusal(BLOCKED_CODE)
    return super.fetch(request)
  }

  onConnect(connection: Connection<{ network?: string }>, { request }: ConnectionContext) {
    connection.setState({ network: networkOf(request) })
    connection.send(JSON.stringify(this.list()))
  }

  /** The home page only listens, so this is a script wasting the daily quota. */
  async onMessage(connection: Connection<{ network?: string }>) {
    if (connection.readyState === WebSocket.OPEN) return connection.close(FLOOD_CODE)
    if (++this.lateMessages !== LATE_MESSAGE_LIMIT) return

    const { storage } = this.ctx
    storage.kv.put(`blocked:${connection.state?.network}`, Date.now())
    await storage.setAlarm(Date.now() + BLOCK_TIME)
    await storage.sync()
    this.ctx.abort('Cut off a connection that kept sending after it was closed')
  }

  /** Runs `BLOCK_TIME` after the newest block, so all of them are over. */
  onAlarm() {
    const { kv } = this.ctx.storage
    for (const [key] of kv.list({ prefix: 'blocked:' })) kv.delete(key)
  }

  list() {
    return this.ctx.storage.sql
      .exec<{ roomId: string; isPrivate: number }>(
        'SELECT roomId, isPrivate FROM rooms WHERE createdAt > ? ORDER BY createdAt DESC LIMIT ?',
        Date.now() - MAX_LIFETIME,
        LIST_LIMIT,
      )
      .toArray()
      .map(({ roomId, isPrivate }): OpenRoom => ({ roomId, isPrivate: Boolean(isPrivate) }))
  }
}
