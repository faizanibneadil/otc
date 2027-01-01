import { DurableObject } from 'cloudflare:workers'

const BLOCK_TIME = 10 * 60_000
const STRIKE_LIMIT = 3

/**
 * One for each internet connection (IP address) that joins rooms, because a block must hold in all of
 * them. A strike is a disconnect for flooding a room with invalid messages, which the app never sends.
 */
export class FloodGuard extends DurableObject {
  async addStrike() {
    const count = this.strikes.count + 1
    this.ctx.storage.kv.put('strikes', { count, lastAt: Date.now() })
    await this.ctx.storage.setAlarm(Date.now() + BLOCK_TIME)
  }

  /** Milliseconds until this connection may join a room again, 0 if it may now. */
  blockedFor() {
    const { count, lastAt } = this.strikes
    return count >= STRIKE_LIMIT ? lastAt + BLOCK_TIME - Date.now() : 0
  }

  async alarm() {
    await this.ctx.storage.deleteAll()
  }

  /** Starts over once the last strike is `BLOCK_TIME` ago, even if the alarm is late. */
  private get strikes() {
    const stored = this.ctx.storage.kv.get<{ count: number; lastAt: number }>('strikes')
    return stored && stored.lastAt + BLOCK_TIME > Date.now() ? stored : { count: 0, lastAt: 0 }
  }
}
