import { env, exports } from 'cloudflare:workers'

// 32 characters that are hard to mix up when read aloud or typed (no i, l, o, u)
const ID_ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz'
const ID_LENGTH = 10

export async function createRoom() {
  const roomId = generateRoomId()
  await getRoom(roomId).create()
  return roomId
}

/** Limits how many rooms one IP address can create. The numbers are in cloudflare.config.ts. */
export async function mayCreateRoom(request: Request) {
  const ip = request.headers.get('CF-Connecting-IP')
  // Cloudflare always sets it, so it is only missing in tests
  if (!ip) return true

  // One IPv6 user owns a whole /64 range, so count the range instead of the single address
  const key = ip.includes(':') ? ipv6Range(ip) : ip
  const { success } = await env.ROOM_CREATION_LIMIT.limit({ key })
  return success
}

/** The first 4 of the 8 groups. `::` stands for the groups of zeros that were left out. */
function ipv6Range(ip: string) {
  const [start, end = []] = ip.split('::').map((part) => part.split(':'))
  const zeros = Array<string>(8 - start.length - end.length).fill('0')
  return [...start, ...zeros, ...end].slice(0, 4).join(':')
}

export function getRoom(roomId: string) {
  // Phone keyboards like to capitalise the first letter
  return exports.ChatRoom.getByName(roomId.toLowerCase())
}

/** The ID is the only key to a room, so it must be impossible to guess (50 random bits). */
function generateRoomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(ID_LENGTH))
  return Array.from(bytes, (byte) => ID_ALPHABET[byte % ID_ALPHABET.length]).join('')
}
