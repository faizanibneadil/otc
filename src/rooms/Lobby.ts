import { type Connection, Server } from 'partyserver'
import { MAX_LIFETIME } from '@/rooms/ChatRoom'
import type { OpenRoom } from '@/rooms/protocol'

// shortcut: the home page shows only the newest rooms, add paging or search if more are open at once
const LIST_LIMIT = 50

/** The open rooms with someone inside, sent live to everyone on the home page. Rooms add and remove themselves. */
export class Lobby extends Server {
  static options = { hibernate: true }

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

  onConnect(connection: Connection) {
    connection.send(JSON.stringify(this.list()))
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
