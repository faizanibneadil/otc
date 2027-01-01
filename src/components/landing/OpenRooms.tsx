import { Link } from '@tanstack/react-router'
import { LockIcon, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { RoomAvatar } from '@/components/room/RoomAvatar'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { BLOCKED_CODE, type OpenRoom, roomName } from '@/rooms/protocol'

/** A browser waits minutes for an answer, and Chrome holds back the connection of a room in another tab meanwhile. */
const ANSWER_TIMEOUT = 5000
const RETRY_DELAY = 3000
/** Longer, because a normal request holds nothing back, and it is what slow connections are left with. */
const LOAD_TIMEOUT = 10_000
/** How long the live connection gets before the list is asked for the normal way. */
const FALLBACK_DELAY = 1000
/** So that a quick refresh is still seen to happen. */
const MIN_SPIN = 500

/** `rooms` is undefined until the list arrives. After that it stays current by itself over a WebSocket. */
function useOpenRooms() {
  const [rooms, setRooms] = useState<OpenRoom[]>()
  const [refreshing, setRefreshing] = useState(false)
  const [failed, setFailed] = useState(false)
  const refreshRef = useRef<() => Promise<boolean>>(undefined)

  useEffect(() => {
    const url = new URL('/api/rooms', location.href)
    url.protocol = url.protocol.replace('http', 'ws')
    let socket: WebSocket | undefined
    let live = false
    let fallbackTimer: ReturnType<typeof setTimeout>
    // Not right away, for the same reason as in useChatRoom.ts
    let retryTimer = setTimeout(start)

    function disconnect() {
      clearTimeout(retryTimer)
      clearTimeout(fallbackTimer)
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
        setFailed(false)
        setRooms(JSON.parse(data))
      }
      socket.onclose = ({ code }) => {
        clearTimeout(retryTimer)
        live = false
        // For minutes, and each try would cost a request. The Refresh button still works
        if (code === BLOCKED_CODE) return
        retryTimer = setTimeout(connect, RETRY_DELAY)
      }
    }

    /** Works where browser extensions, VPNs or office networks block WebSockets. False if it failed. */
    async function load() {
      try {
        const response = await fetch('/api/rooms', { signal: AbortSignal.timeout(LOAD_TIMEOUT) })
        if (!response.ok) return live
        const list = (await response.json()) as OpenRoom[]
        if (!live) setRooms(list)
        return true
      } catch {
        return live
      }
    }

    /** No requests in the background. On return the list is asked for again, as after a network change. */
    function start() {
      connect()
      if (document.hidden) return
      // Once and not again and again: every request counts towards the hosting plan's daily limit
      fallbackTimer = setTimeout(() => {
        if (!live) void load()
      }, FALLBACK_DELAY)
    }

    refreshRef.current = () => {
      // Also a new connection: after a network change, a dead one can look open for minutes
      connect()
      return load()
    }

    document.addEventListener('visibilitychange', start)
    window.addEventListener('online', start)
    return () => {
      document.removeEventListener('visibilitychange', start)
      window.removeEventListener('online', start)
      disconnect()
    }
  }, [])

  async function refresh() {
    if (refreshing) return
    setRefreshing(true)
    setFailed(false)
    const [loaded] = await Promise.all([
      refreshRef.current?.(),
      new Promise((resolve) => setTimeout(resolve, MIN_SPIN)),
    ])
    setFailed(!loaded)
    setRefreshing(false)
  }

  return { rooms, refresh, refreshing, failed }
}

/** The open rooms in one row that scrolls sideways. Tighter on low screens, so the first view still fits on one. */
export function OpenRooms() {
  const { rooms, refresh, refreshing, failed } = useOpenRooms()
  let notice = ''
  if (failed) notice = 'Could not refresh. Try again.'
  else if (rooms?.length === 0) notice = 'No open rooms right now.'

  return (
    <section
      aria-labelledby="open-rooms"
      className="min-w-0 pt-3 text-sm [@media(max-height:36rem)]:pt-0"
    >
      <div className="mx-auto flex w-[calc(100%-2rem)] max-w-2xl items-center justify-between">
        <h2 id="open-rooms" className="font-medium">
          Open rooms
        </h2>
        <Button
          variant="ghost"
          className="-mr-3 h-8 [@media(max-height:25rem)]:h-7 hover:bg-primary-foreground/15 hover:text-primary-foreground focus-visible:ring-primary-foreground"
          disabled={refreshing}
          // Keeps keyboard focus on the button while it waits
          focusableWhenDisabled
          onClick={refresh}
        >
          <RefreshCw aria-hidden="true" className={cn(refreshing && 'motion-safe:animate-spin')} />
          Refresh
        </Button>
      </div>
      <p role="status" className="px-4 text-center not-empty:py-2">
        {notice}
      </p>
      <div className="overflow-x-auto [scrollbar-width:thin]">
        <ul className="mx-auto flex w-max gap-2 px-4 pt-1 pb-3 sm:gap-4 [@media(max-height:36rem)]:pt-0.5 [@media(max-height:36rem)]:pb-1">
          {rooms?.map(({ roomId, isPrivate }) => (
            <li key={roomId} className="w-20 sm:w-24">
              <Link
                to="/room/$roomId"
                params={{ roomId }}
                title={roomName(roomId)}
                className="group flex flex-col items-center gap-2 rounded-2xl text-sm [@media(max-height:36rem)]:gap-1 font-medium outline-none focus-visible:ring-3 focus-visible:ring-primary-foreground"
              >
                <span className="relative">
                  <RoomAvatar
                    roomId={roomId}
                    className="size-16 [@media(max-height:36rem)]:size-14 [@media(max-height:25rem)]:size-12 border-2 border-primary-foreground transition-transform group-hover:scale-105 motion-reduce:transition-none"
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
      </div>
    </section>
  )
}
