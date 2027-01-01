// What the browser and a room say to each other. Safe to import from both sides.

export const MAX_MESSAGE_LENGTH = 2000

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
      messages: ChatMessage[]
      expiresAt: number
      now: number
    }
  | { type: 'message'; message: ChatMessage; expiresAt: number }
  | { type: 'people'; count: number }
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

/** Finds the room ID in what a person typed or pasted: the ID itself or a room link. */
export function parseRoomId(input: string) {
  // Same alphabet and length as generateRoomId in rooms.server.ts
  const pattern = /(?<![0-9a-z])[0-9a-hjkmnp-tv-z]{10}(?![0-9a-z])/
  return input.replace(/\s/g, '').toLowerCase().match(pattern)?.[0] ?? null
}
