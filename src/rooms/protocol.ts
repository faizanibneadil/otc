// What the browser and a room say to each other. Safe to import from both sides.

export const MAX_MESSAGE_LENGTH = 2000

/** Longest `_pk` a browser may connect with, in UTF-8 bytes. Cloudflare cannot tag a socket with more. */
export const MAX_KEY_LENGTH = 256

/** WebSocket close code: the room has expired or never existed, so reconnecting is pointless. */
export const ROOM_ENDED_CODE = 4404

export type ChatMessage = {
  id: number
  /** Same person, same value, for as long as they connect with the same `_pk`. */
  senderId: string
  /** Random, given by the room. Only one person in the room has it. */
  senderName: string
  text: string
  sentAt: number
}

/** Browser to room, as JSON. */
export type ClientEvent = { type: 'message'; text: string }

/** Room to browser, as JSON. Times are Unix milliseconds. */
export type ServerEvent =
  /** `now` is the server's clock, so a wrong clock in the browser does not matter. */
  | {
      type: 'welcome'
      senderId: string
      name: string
      messages: ChatMessage[]
      expiresAt: number
      now: number
    }
  | { type: 'message'; message: ChatMessage; expiresAt: number }
  | { type: 'people'; count: number }
  /**
   * Only to the sender: the message was not saved or shown to anyone, because the sender, their
   * internet connection or the whole room is sending too fast. `text` is that message, to put back
   * in the input. `retryAfter` is how many milliseconds to wait, so a wrong clock in the browser
   * does not matter.
   */
  | { type: 'rate-limited'; text: string; retryAfter: number }

/** Returns null for anything that is not a valid event, because clients can send any data. */
export function parseClientEvent(data: unknown): ClientEvent | null {
  if (typeof data !== 'string') return null

  let event: Partial<ClientEvent> | null
  try {
    event = JSON.parse(data)
  } catch {
    return null
  }

  if (event?.type !== 'message' || typeof event.text !== 'string') return null
  const text = event.text.trim()
  if (!text || text.length > MAX_MESSAGE_LENGTH) return null
  return { type: 'message', text }
}

/** Finds the room ID in what a person typed or pasted: the ID itself or a room link. */
export function parseRoomId(input: string) {
  // Same alphabet and length as generateRoomId in rooms.server.ts
  const pattern = /(?<![0-9a-z])[0-9a-hjkmnp-tv-z]{10}(?![0-9a-z])/
  return input.replace(/\s/g, '').toLowerCase().match(pattern)?.[0] ?? null
}
