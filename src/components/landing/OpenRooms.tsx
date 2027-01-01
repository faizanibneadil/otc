import { Link } from '@tanstack/react-router'
import { LockIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { RoomAvatar } from '@/components/room/RoomAvatar'
import { type OpenRoom, roomName } from '@/rooms/protocol'

const RETRY_DELAY = 10_000

/** Undefined until the list arrives. After that it stays current by itself. */
function useOpenRooms() {
  const [rooms, setRooms] = useState<OpenRoom[]>()

  useEffect(() => {
    const url = new URL('/api/rooms', location.href)
    url.protocol = url.protocol.replace('http', 'ws')
    let socket: WebSocket | undefined
    // Not right away, for the same reason as in useChatRoom.ts
    let timer = setTimeout(connect)

    function connect() {
      socket = new WebSocket(url)
      socket.onmessage = ({ data }) => setRooms(JSON.parse(data))
      socket.onclose = () => (timer = setTimeout(connect, RETRY_DELAY))
    }

    return () => {
      clearTimeout(timer)
      if (!socket) return
      socket.onclose = null
      socket.close()
    }
  }, [])

  return rooms
}

export function OpenRooms() {
  const rooms = useOpenRooms()

  return (
    <section
      aria-labelledby="open-rooms"
      className="flex flex-col items-center gap-8 border-b px-4 py-14 text-center sm:px-6 md:py-20"
    >
      <div className="flex flex-col gap-2">
        <h2 id="open-rooms" className="font-heading text-3xl font-bold tracking-tight md:text-4xl">
          Open rooms
        </h2>
        <p className="text-balance text-muted-foreground">
          {rooms?.length === 0
            ? 'No room is open right now. Create the first one.'
            : 'Pick a room to join it. A lock means you need the PIN from the person who created it.'}
        </p>
      </div>
      {rooms && rooms.length > 0 && (
        <ul className="flex max-w-5xl flex-wrap justify-center gap-x-4 gap-y-8 sm:gap-x-8">
          {rooms.map(({ roomId, isPrivate }) => (
            <li key={roomId} className="w-24 sm:w-28">
              <Link
                to="/room/$roomId"
                params={{ roomId }}
                className="group flex flex-col items-center gap-3 rounded-3xl text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                <span className="relative">
                  <RoomAvatar
                    roomId={roomId}
                    className="size-20 transition-transform group-hover:scale-105 motion-reduce:transition-none sm:size-24"
                  />
                  {isPrivate && (
                    <span className="absolute right-0 bottom-0 grid size-8 place-items-center rounded-full border-2 border-background bg-primary text-primary-foreground">
                      <LockIcon aria-label="Private" className="size-4" />
                    </span>
                  )}
                </span>
                <span className="room-id line-clamp-2 max-w-full wrap-break-word">
                  {roomName(roomId)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
