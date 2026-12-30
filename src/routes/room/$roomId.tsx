import { createFileRoute, notFound } from '@tanstack/react-router'
import { Room } from '@/components/room/Room'
import { parseRoomId } from '@/rooms/protocol'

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
            { title: `Room ${loaderData} | OTC` },
            // The link is the only key to a room, so keep it out of search results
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
  return <Room key={roomId} roomId={roomId} />
}
