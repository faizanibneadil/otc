import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { isWithinLimit, networkOf } from '@/rooms/network.server'
import { createRoom } from '@/rooms/rooms.server'

export const Route = createFileRoute('/api/rooms/')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!(await isWithinLimit(env.ROOM_CREATION_LIMIT, networkOf(request)))) {
          return new Response('Too many rooms', { status: 429, headers: { 'Retry-After': '60' } })
        }
        return Response.json({ roomId: await createRoom() }, { status: 201 })
      },
    },
  },
})
