import { useCallback, useEffect, useRef, useState } from 'react'
import {
  BLOCKED_CODE,
  type ChatMessage,
  LEFT_CODE,
  PIN_NEEDED_CODE,
  ROOM_ENDED_CODE,
  type ServerEvent,
  TOO_MANY_PINS_CODE,
  type Voice,
} from '@/rooms/protocol'
import { useMessageSound } from '@/rooms/useMessageSound'

const MAX_RETRY_DELAY = 10_000
/**
 * Some joins never get an answer, and a browser waits minutes before it gives up, while a new attempt
 * often works at once. Doubles after each one, so that a slow connection still gets in.
 */
const JOIN_TIMEOUT = 5000
const MAX_JOIN_TIMEOUT = 30_000
/** From the room's first sign of life until its whole history is in: up to 2 MB, on a slow connection. */
const HISTORY_TIMEOUT = 120_000
/** A phone that changes networks can keep a dead socket that never reports its close. */
const ECHO_TIMEOUT = 10_000
/** A voice message can take much longer to upload on a slow connection. */
const VOICE_ECHO_TIMEOUT = 60_000

/**
 * Joins a room and stays in it until it ends, reconnecting when the network drops. `createdPin` is
 * the PIN of a private room that this person just created.
 */
export function useChatRoom(roomId: string, createdPin?: string) {
  const [status, setStatus] = useState<
    'connecting' | 'open' | 'locked' | 'blocked' | 'ended' | 'full'
  >('connecting')
  /** Set while a private room keeps this person out. */
  const [pinProblem, setPinProblem] = useState<'missing' | 'wrong' | 'too-many'>()
  /** On this browser's clock: when the next PIN may be tried. Undefined if never. */
  const [pinAllowedAt, setPinAllowedAt] = useState<number>()
  /** On this browser's clock: when this internet connection may join a room again. */
  const [blockedUntil, setBlockedUntil] = useState<number>()
  /** Of a private room, once inside. */
  const [pin, setPin] = useState<string>()
  const typedPinRef = useRef(createdPin)
  const [senderId, setSenderId] = useState<string>()
  const [name, setName] = useState<string>()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [peopleCount, setPeopleCount] = useState<number>()
  /** On this browser's clock. */
  const [closesAt, setClosesAt] = useState<number>()
  /** The unsent text. Messages the room did not accept come back here. */
  const [draft, setDraft] = useState('')
  /** Seconds to wait after sending too fast, 0 when sending is allowed. */
  const [waitSeconds, setWaitSeconds] = useState(0)

  const [sendingVoice, setSendingVoice] = useState(false)
  /** A recording that was not sent, or that the room did not accept. */
  const [unsentVoice, setUnsentVoice] = useState<Voice>()

  const sendRef = useRef<(text: string) => void>(undefined)
  /** Returns false when there is no connection to send on. */
  const sendVoiceRef = useRef<(voice: Voice) => boolean>(undefined)
  const askServerRef = useRef<() => void>(undefined)
  /** Turned on while the microphone records, which would pick the sound up. */
  const muteSoundRef = useRef(false)
  const playSound = useMessageSound()
  const stopped = ['ended', 'full', 'locked', 'blocked'].includes(status)
  /**
   * When the time is up, joins again to ask the room. Only its answer counts: after a locked phone or
   * a lost network, `closesAt` can be older than messages that kept the room open.
   */
  const checkEnded = useCallback(() => askServerRef.current?.(), [])

  useEffect(() => {
    if (stopped) return

    const url = new URL(`/api/rooms/${roomId}?_pk=${privateKey(roomId)}`, location.href)
    url.protocol = url.protocol.replace('http', 'ws')
    const typedPin = typedPinRef.current
    if (typedPin) url.searchParams.set('pin', typedPin)
    let failures = 0
    let joinTimeout = JOIN_TIMEOUT
    /** Undefined until the first join: the history someone finds on arrival is not news. */
    let lastMessageId: number | undefined
    let joined = false
    let retryTimer: ReturnType<typeof setTimeout>
    let waitTimer: ReturnType<typeof setInterval>
    let disconnect: ((code?: number) => void) | undefined

    function soundIfNew(messages: ChatMessage[], ownId: string) {
      const seen = lastMessageId ?? Infinity
      const isNew = messages.some(({ id, senderId }) => id > seen && senderId !== ownId)
      if (isNew && !muteSoundRef.current) void playSound()
      lastMessageId = messages.at(-1)?.id ?? lastMessageId ?? 0
    }

    function connect() {
      const socket = new WebSocket(url)
      let clockOffset = 0
      let ownId = ''
      let unconfirmed: string[] = []
      let uploading: Voice | undefined
      let echoTimer: ReturnType<typeof setTimeout>
      const giveUp = () => {
        joinTimeout = Math.min(joinTimeout * 2, MAX_JOIN_TIMEOUT)
        reconnect()
      }
      let joinTimer = setTimeout(giveUp, joinTimeout)

      const confirm = (text: string) => {
        const index = unconfirmed.indexOf(text)
        if (index >= 0) unconfirmed.splice(index, 1)
        if (!unconfirmed.length && !uploading) clearTimeout(echoTimer)
      }

      const endUpload = (unsent?: Voice) => {
        if (!uploading) return
        uploading = undefined
        setSendingVoice(false)
        setUnsentVoice(unsent)
        if (!unconfirmed.length) clearTimeout(echoTimer)
      }

      const expectEcho = () => {
        clearTimeout(echoTimer)
        echoTimer = setTimeout(reconnect, uploading ? VOICE_ECHO_TIMEOUT : ECHO_TIMEOUT)
      }

      disconnect = (code) => {
        clearTimeout(joinTimer)
        clearTimeout(echoTimer)
        socket.onmessage = socket.onclose = null
        socket.close(code)
      }

      // Every second until the first connection: where most attempts fail, longer waits keep people out
      const nextDelay = () => (joined ? Math.min(1000 * 2 ** failures++, MAX_RETRY_DELAY) : 1000)
      const reconnect = (delay = nextDelay()) => {
        disconnect?.()
        askServerRef.current = undefined
        setStatus('connecting')
        giveBack(unconfirmed)
        endUpload(uploading)
        unconfirmed = []
        retryTimer = setTimeout(connect, delay)
      }

      sendRef.current = (text) => {
        socket.send(JSON.stringify({ type: 'message', text }))
        unconfirmed.push(text)
        expectEcho()
      }

      sendVoiceRef.current = (voice) => {
        if (socket.readyState !== WebSocket.OPEN) return false
        socket.send(JSON.stringify({ type: 'voice', voice }))
        uploading = voice
        setSendingVoice(true)
        setUnsentVoice(undefined)
        expectEcho()
        return true
      }

      socket.onclose = ({ code, reason }) => {
        if (code === ROOM_ENDED_CODE) setStatus('ended')
        else if (code === PIN_NEEDED_CODE || code === TOO_MANY_PINS_CODE) {
          setPinProblem(code === TOO_MANY_PINS_CODE ? 'too-many' : typedPin ? 'wrong' : 'missing')
          setPinAllowedAt(reason ? Date.now() + Number(reason) : undefined)
          setStatus('locked')
        } else if (code === BLOCKED_CODE) {
          setBlockedUntil(Date.now() + Number(reason))
          setStatus('blocked')
        } else reconnect()
      }

      socket.onmessage = ({ data }) => {
        const event = JSON.parse(data) as ServerEvent
        switch (event.type) {
          case 'welcome':
            clearTimeout(joinTimer)
            joinTimeout = JOIN_TIMEOUT
            failures = 0
            joined = true
            url.searchParams.set('createdAt', `${event.createdAt}`)
            askServerRef.current = () => reconnect(0)
            clockOffset = Date.now() - event.now
            ownId = event.senderId
            setSenderId(event.senderId)
            setName(event.name)
            setPin(event.pin)
            setPinProblem(undefined)
            // The room does not keep recordings, so the ones heard here stay playable after a reconnect
            setMessages((previous) =>
              event.messages.map(
                (message) =>
                  (!message.text && previous.find(({ id }) => id === message.id)) || message,
              ),
            )
            // After a lost connection, this has the messages that were missed
            soundIfNew(event.messages, ownId)
            setClosesAt(event.expiresAt + clockOffset)
            setStatus('open')
            break
          case 'message':
            if (event.message.senderId === ownId) {
              if (!event.message.voice) confirm(event.message.text)
              else if (event.message.voice.audio === uploading?.audio) endUpload()
            }
            setMessages((previous) => [...previous, event.message])
            soundIfNew([event.message], ownId)
            setClosesAt(event.expiresAt + clockOffset)
            break
          case 'people':
            if (!ownId) {
              clearTimeout(joinTimer)
              joinTimer = setTimeout(giveUp, HISTORY_TIMEOUT)
            }
            setPeopleCount(event.count)
            break
          case 'full':
            // Right away, or the close that follows would show the room as just closed
            disconnect?.()
            setStatus('full')
            break
          case 'rate-limited':
            if (event.text) {
              confirm(event.text)
              giveBack([event.text])
            } else endUpload(uploading)
            setWaitSeconds(Math.ceil(event.retryAfter / 1000))
            clearInterval(waitTimer)
            waitTimer = setInterval(
              () => setWaitSeconds((seconds) => Math.max(0, seconds - 1)),
              1000,
            )
            break
        }
      }
    }

    function giveBack(texts: string[]) {
      setDraft((current) => [...texts, current].filter(Boolean).join(' '))
    }

    // Not right away, only for the dev server: React runs effects twice there, and Cloudflare's Vite
    // plugin never tells the room about a socket that closed while it was still connecting
    retryTimer = setTimeout(connect)
    return () => {
      clearTimeout(retryTimer)
      clearInterval(waitTimer)
      disconnect?.(LEFT_CODE)
    }
  }, [roomId, stopped, playSound])

  function send() {
    const text = draft.trim()
    if (!text) return
    sendRef.current?.(text)
    setDraft('')
  }

  function sendVoice(voice: Voice) {
    if (!sendVoiceRef.current?.(voice)) setUnsentVoice(voice)
  }

  const allowPin = useCallback(() => setPinProblem('missing'), [])

  const joinAgain = useCallback(() => setStatus('connecting'), [])

  function enterPin(typedPin: string) {
    typedPinRef.current = typedPin
    setStatus('connecting')
  }

  return {
    status,
    pinProblem,
    pinAllowedAt,
    allowPin,
    blockedUntil,
    joinAgain,
    enterPin,
    pin,
    senderId,
    name,
    messages,
    peopleCount,
    closesAt,
    draft,
    setDraft,
    waitSeconds,
    send,
    sendingVoice,
    unsentVoice,
    setUnsentVoice,
    sendVoice,
    checkEnded,
    muteSoundRef,
  }
}

/** Kept for the tab's lifetime, so own messages stay "mine" after a refresh. One per room name, so rooms cannot be linked. */
function privateKey(roomId: string) {
  const name = `room-key:${roomId}`
  try {
    const key = sessionStorage.getItem(name) ?? crypto.randomUUID()
    sessionStorage.setItem(name, key)
    return key
  } catch {
    // Storage is blocked in this browser: chatting still works, a refresh just forgets who you were
    return crypto.randomUUID()
  }
}
