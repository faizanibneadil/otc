import { createFileRoute } from '@tanstack/react-router'
import { getRoom } from '@/rooms/rooms.server'

export const Route = createFileRoute('/api/rooms/$roomId')({
  server: {
    handlers: {
      GET: ({ request, params }) => {
        if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
          return new Response('Expected a WebSocket', { status: 426 })
        }
        return getRoom(params.roomId).fetch(request)
      },
    },
  },
})
