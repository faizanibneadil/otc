import { createFileRoute, notFound, useLocation } from '@tanstack/react-router'
import { Room } from '@/components/room/Room'
import { parseRoomId, roomName } from '@/rooms/protocol'

export const Route = createFileRoute('/room/$roomId')({
  loader: ({ params }) => {
    const roomId = parseRoomId(params.roomId)
    if (!roomId) throw notFound()
    return roomId
  },
  head: ({ loaderData }) =>
    loaderData
      ? {
          meta: [
            { title: `${roomName(loaderData)} | OTC` },
            // A room is gone within an hour, so keep it out of search results
            { name: 'robots', content: 'noindex' },
            // Android: shrink the page above the keyboard instead of sliding it under
            {
              name: 'viewport',
              content: 'width=device-width, initial-scale=1, interactive-widget=resizes-content',
            },
          ],
        }
      : {},
  component: RoomPage,
})

function RoomPage() {
  const roomId = Route.useLoaderData()
  const { pin, createdAt } = useLocation({ select: ({ state }) => state })
  // createdAt: a new room can have the name of the closed one that is on the screen
  return <Room key={`${roomId} ${createdAt}`} roomId={roomId} createdPin={pin} />
}
