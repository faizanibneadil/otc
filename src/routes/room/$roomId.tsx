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
  const pin = useLocation({ select: ({ state }) => state.pin })
  return <Room key={roomId} roomId={roomId} createdPin={pin} />
}
