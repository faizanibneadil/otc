// What the browser and a room say to each other. Safe to import from both sides.

export const MAX_MESSAGE_LENGTH = 2000

/** In a room's whole life, voice messages included. One more ends the room. */
export const MAX_ROOM_MESSAGES = 500

export const MAX_VOICE_SECONDS = 60

/** In characters. One minute is about 0.3 million, but some browsers record at up to 192 kbit/s. */
export const MAX_VOICE_LENGTH = 2_000_000

/** Longest `_pk` a browser may connect with, in UTF-8 bytes. Cloudflare cannot tag a socket with more. */
export const MAX_KEY_LENGTH = 256

/** WebSocket close code: the room has expired or never existed, so reconnecting is pointless. */
export const ROOM_ENDED_CODE = 4404

export type Voice = {
  /** The recording as a base64 data URL. */
  audio: string
  /** From the sender, because recordings do not carry their own length in every browser. */
  seconds: number
}

/** WebSocket close code from the browser: the person left on purpose, not by a refresh or a lost network. */
export const LEFT_CODE = 4000

/**
 * WebSocket close codes of a private room: it needs the right PIN, or it got too many wrong ones. Then
 * the close reason is the milliseconds to wait, or empty if nobody new gets in anymore.
 */
export const PIN_NEEDED_CODE = 4401
export const TOO_MANY_PINS_CODE = 4429

/** WebSocket close code: this connection sent too many invalid messages. */
export const FLOOD_CODE = 4008

/**
 * WebSocket close code: this internet connection was closed with `FLOOD_CODE` too often and cannot
 * join any room for now. The close reason is the milliseconds to wait.
 */
export const BLOCKED_CODE = 4403

export const MAX_ROOM_NAME_LENGTH = 30

export const PIN_LENGTH = 6

export const isPin = (value: unknown): value is string =>
  typeof value === 'string' && value.length === PIN_LENGTH && /^[0-9]+$/.test(value)

/** What the home page shows of a room. Its WebSocket sends the whole list again on every change. */
export type OpenRoom = { roomId: string; isPrivate: boolean }

export type ChatMessage = {
  id: number
  /** Same person, same value, for as long as they connect with the same `_pk`. */
  senderId: string
  /** Random, given by the room. Only one person in the room has it. */
  senderName: string
  /** Empty for a voice message. */
  text: string
  /**
   * Never stored: the room passes it on once, to the people who are connected. A voice message from
   * the history does not have it.
   */
  voice?: Voice
  sentAt: number
}

/** Browser to room, as JSON. */
export type ClientEvent = { type: 'message'; text: string } | { type: 'voice'; voice: Voice }

/** Room to browser, as JSON. Times are Unix milliseconds. */
export type ServerEvent =
  /** `now` is the server's clock, so a wrong clock in the browser does not matter. */
  | {
      type: 'welcome'
      senderId: string
      name: string
      /** Only in a private room, so that anyone inside can pass it on. */
      pin?: string
      messages: ChatMessage[]
      /** Sent back as `createdAt` in the address when reconnecting, so a new room with the same name refuses it. */
      createdAt: number
      expiresAt: number
      now: number
    }
  | { type: 'message'; message: ChatMessage; expiresAt: number }
  | { type: 'people'; count: number }
  /** The room ends because it has `MAX_ROOM_MESSAGES`. Sent ahead of the close, which can arrive 10 seconds late. */
  | { type: 'full' }
  /**
   * Only to the sender: the message was not saved or shown to anyone, because the sender, their
   * internet connection or the whole room is sending too fast. `text` is that message, to put back
   * in the input, and empty for a voice message. `retryAfter` is how many milliseconds to wait, so a wrong clock in the browser
   * does not matter.
   */
  | { type: 'rate-limited'; text: string; retryAfter: number }

/** Returns null for anything that is not a valid event, because clients can send any data. */
export function parseClientEvent(data: unknown): ClientEvent | null {
  if (typeof data !== 'string') return null

  let event: { type?: unknown; text?: unknown; voice?: Partial<Voice> | null } | null
  try {
    event = JSON.parse(data)
  } catch {
    return null
  }

  if (event?.type === 'voice') {
    const { audio, seconds } = event.voice ?? {}
    if (!isVoiceAudio(audio) || typeof seconds !== 'number') return null
    if (!(seconds > 0 && seconds <= MAX_VOICE_SECONDS)) return null
    return { type: 'voice', voice: { audio, seconds } }
  }

  if (event?.type !== 'message' || typeof event.text !== 'string') return null
  const text = event.text.trim()
  if (!text || text.length > MAX_MESSAGE_LENGTH) return null
  return { type: 'message', text }
}

/** Strict, because it is passed on to everyone: their browsers decode it without checking again. */
function isVoiceAudio(audio: unknown): audio is string {
  if (typeof audio !== 'string' || audio.length > MAX_VOICE_LENGTH) return false
  const base64 = /^data:audio\/(?:mp4|webm|ogg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(audio)?.[1]
  return base64 !== undefined && base64.length % 4 === 0
}

/**
 * The room ID for a name that a person typed, or for a room link: "Friday Plans!" becomes
 * "friday-plans". Letters of every script stay. Null when nothing is left or it is too long.
 */
export function parseRoomId(input: string) {
  const [, linked] = input.match(/\/room\/([^/?#\s]+)/) ?? []
  let name = input
  try {
    if (linked) name = decodeURIComponent(linked)
  } catch {
    return null
  }
  const roomId = name
    .normalize('NFKC')
    .toLowerCase()
    // Apostrophes, and the invisible joiners that Urdu and Hindi keyboards add
    .replace(/['’\u200c\u200d]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
  return roomId && roomId.length <= MAX_ROOM_NAME_LENGTH ? roomId : null
}

/** How a room's name is shown: "Friday Plans" for "friday-plans". */
export const roomName = (roomId: string) =>
  roomId.replaceAll('-', ' ').replace(/(^| )\S/g, (start) => start.toUpperCase())
