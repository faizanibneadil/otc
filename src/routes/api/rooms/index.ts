import { createFileRoute } from '@tanstack/react-router'
import { createRoom, mayCreateRoom } from '@/rooms/rooms.server'

export const Route = createFileRoute('/api/rooms/')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!(await mayCreateRoom(request))) {
          return new Response('Too many rooms', { status: 429, headers: { 'Retry-After': '60' } })
        }
        return Response.json({ roomId: await createRoom() }, { status: 201 })
      },
    },
  },
})
