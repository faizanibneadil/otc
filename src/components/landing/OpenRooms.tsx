import { Link } from '@tanstack/react-router'
import { LockIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { RoomAvatar } from '@/components/room/RoomAvatar'
import { type OpenRoom, roomName } from '@/rooms/protocol'

/** A browser waits minutes for an answer, and Chrome holds back the connection of a room in another tab meanwhile. */
const ANSWER_TIMEOUT = 5000
const RETRY_DELAY = 3000
/** Every poll counts towards the hosting plan's daily requests. */
const POLL_DELAY = 20_000

/** Undefined until the list arrives. After that it stays current by itself. */
function useOpenRooms() {
  const [rooms, setRooms] = useState<OpenRoom[]>()

  useEffect(() => {
    const url = new URL('/api/rooms', location.href)
    url.protocol = url.protocol.replace('http', 'ws')
    let socket: WebSocket | undefined
    let live = false
    let polledAt = 0
    // Not right away, for the same reason as in useChatRoom.ts
    let retryTimer = setTimeout(connect)
    const pollTimer = setInterval(poll, RETRY_DELAY)

    function disconnect() {
      clearTimeout(retryTimer)
      live = false
      if (!socket) return
      socket.onmessage = socket.onclose = null
      socket.close()
    }

    function connect() {
      disconnect()
      if (document.hidden) return
      socket = new WebSocket(url)
      retryTimer = setTimeout(connect, ANSWER_TIMEOUT)
      socket.onmessage = ({ data }) => {
        clearTimeout(retryTimer)
        live = true
        setRooms(JSON.parse(data))
      }
      socket.onclose = () => {
        clearTimeout(retryTimer)
        live = false
        retryTimer = setTimeout(connect, RETRY_DELAY)
      }
    }

    /** Some browser extensions, VPNs and office networks block WebSockets, so ask the normal way meanwhile. */
    async function poll() {
      if (live || document.hidden || Date.now() - polledAt < POLL_DELAY) return
      polledAt = Date.now()
      try {
        const response = await fetch('/api/rooms')
        if (!response.ok) return
        const list = (await response.json()) as OpenRoom[]
        if (!live) setRooms(list)
      } catch {
        // Offline: the next try comes by itself
      }
    }

    /** After sleeping in the background or a network change, a dead socket can look open for minutes. */
    function refresh() {
      if (document.hidden) {
        if (!live) disconnect()
        return
      }
      connect()
      void poll()
    }

    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
      clearInterval(pollTimer)
      disconnect()
    }
  }, [])

  return rooms
}

/** The open rooms in one row that scrolls sideways, so the first screen keeps its height. Nothing while there are none. */
export function OpenRooms() {
  const rooms = useOpenRooms()
  if (!rooms?.length) return null

  return (
    <section aria-label="Open rooms" className="max-w-full overflow-x-auto [scrollbar-width:thin]">
      <ul className="mx-auto flex w-max gap-2 px-4 pt-5 pb-3 sm:gap-4 [@media(max-height:25rem)]:pt-1">
        {rooms.map(({ roomId, isPrivate }) => (
          <li key={roomId} className="w-20 sm:w-24">
            <Link
              to="/room/$roomId"
              params={{ roomId }}
              title={roomName(roomId)}
              className="group flex flex-col items-center gap-2 rounded-2xl text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-primary-foreground"
            >
              <span className="relative">
                <RoomAvatar
                  roomId={roomId}
                  className="size-16 border-2 border-primary-foreground transition-transform group-hover:scale-105 motion-reduce:transition-none"
                />
                {isPrivate && (
                  <span className="absolute -right-1 bottom-0 grid size-6 place-items-center rounded-full bg-primary-foreground text-primary">
                    <LockIcon aria-label="Private" className="size-3.5" />
                  </span>
                )}
              </span>
              <span dir="auto" className="room-id max-w-full truncate">
                {roomName(roomId)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
