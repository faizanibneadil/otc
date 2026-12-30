import { useCallback, useEffect, useRef, useState } from 'react'
import { type ChatMessage, ROOM_ENDED_CODE, type ServerEvent } from '@/rooms/protocol'

const MAX_RETRY_DELAY = 10_000
/** A phone that changes networks can keep a dead socket that never reports its close. */
const ECHO_TIMEOUT = 10_000

/** Joins a room and stays in it until it ends, reconnecting when the network drops. */
export function useChatRoom(roomId: string) {
  const [status, setStatus] = useState<'connecting' | 'open' | 'ended'>('connecting')
  const [senderId, setSenderId] = useState<string>()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [peopleCount, setPeopleCount] = useState<number>()
  /** On this browser's clock. */
  const [closesAt, setClosesAt] = useState<number>()
  /** The unsent text. Messages the room did not accept come back here. */
  const [draft, setDraft] = useState('')
  /** Seconds to wait after sending too fast, 0 when sending is allowed. */
  const [waitSeconds, setWaitSeconds] = useState(0)

  const sendRef = useRef<(text: string) => void>(undefined)
  const ended = status === 'ended'
  const end = useCallback(() => setStatus('ended'), [])

  useEffect(() => {
    if (ended) return

    const url = new URL(`/api/rooms/${roomId}?_pk=${privateKey(roomId)}`, location.href)
    url.protocol = url.protocol.replace('http', 'ws')
    let failures = 0
    let retryTimer: ReturnType<typeof setTimeout>
    let waitTimer: ReturnType<typeof setTimeout>
    let disconnect: (() => void) | undefined

    function connect() {
      const socket = new WebSocket(url)
      let clockOffset = 0
      let ownId = ''
      let unconfirmed: string[] = []
      let echoTimer: ReturnType<typeof setTimeout>

      const confirm = (text: string) => {
        const index = unconfirmed.indexOf(text)
        if (index >= 0) unconfirmed.splice(index, 1)
        if (!unconfirmed.length) clearTimeout(echoTimer)
      }

      disconnect = () => {
        clearTimeout(echoTimer)
        socket.onmessage = socket.onclose = null
        socket.close()
      }

      const reconnect = () => {
        disconnect?.()
        setStatus('connecting')
        giveBack(unconfirmed)
        unconfirmed = []
        retryTimer = setTimeout(connect, Math.min(1000 * 2 ** failures++, MAX_RETRY_DELAY))
      }

      sendRef.current = (text) => {
        socket.send(JSON.stringify({ type: 'message', text }))
        unconfirmed.push(text)
        clearTimeout(echoTimer)
        echoTimer = setTimeout(reconnect, ECHO_TIMEOUT)
      }

      socket.onclose = ({ code }) => (code === ROOM_ENDED_CODE ? end() : reconnect())

      socket.onmessage = ({ data }) => {
        const event = JSON.parse(data) as ServerEvent
        switch (event.type) {
          case 'welcome':
            failures = 0
            clockOffset = Date.now() - event.now
            ownId = event.senderId
            setSenderId(event.senderId)
            setMessages(event.messages)
            setClosesAt(event.expiresAt + clockOffset)
            setStatus('open')
            break
          case 'message':
            if (event.message.senderId === ownId) confirm(event.message.text)
            setMessages((previous) => [...previous, event.message])
            setClosesAt(event.expiresAt + clockOffset)
            break
          case 'people':
            setPeopleCount(event.count)
            break
          case 'rate-limited':
            confirm(event.text)
            giveBack([event.text])
            setWaitSeconds(Math.ceil(event.retryAfter / 1000))
            clearTimeout(waitTimer)
            waitTimer = setTimeout(() => setWaitSeconds(0), event.retryAfter)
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
      clearTimeout(waitTimer)
      disconnect?.()
    }
  }, [roomId, ended, end])

  function send() {
    const text = draft.trim()
    if (!text) return
    sendRef.current?.(text)
    setDraft('')
  }

  return {
    status,
    senderId,
    messages,
    peopleCount,
    closesAt,
    draft,
    setDraft,
    waitSeconds,
    send,
    end,
  }
}

/** Kept for the tab's lifetime, so own messages stay "mine" after a refresh. One per room, so rooms cannot be linked. */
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
