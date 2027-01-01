import { exports } from 'cloudflare:workers'
import { randomRoomName } from '@/rooms/names.server'
import { parseRoomId } from '@/rooms/protocol'

/** Returns the new room's ID, or null if an open room already has the name. Picks a name if none is given. */
export async function createRoom(roomId?: string, pin?: string) {
  if (roomId) return (await getRoom(roomId).create(pin)) ? roomId : null

  for (let attempt = 1; ; attempt++) {
    // A number after five taken names, so that it ends however many rooms are open
    const name = randomRoomName() + (attempt > 5 ? ` ${attempt}` : '')
    const randomId = parseRoomId(name)!
    if (await getRoom(randomId).create(pin)) return randomId
  }
}

export function getRoom(roomId: string) {
  return exports.ChatRoom.getByName(roomId)
}

/** Counts how often an internet connection flooded a room. */
export function getFloodGuard(network: string) {
  return exports.FloodGuard.getByName(network)
}

/** The one list of open rooms. */
export function getLobby() {
  return exports.Lobby.getByName('lobby')
}
