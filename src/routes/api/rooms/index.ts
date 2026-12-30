import { createFileRoute } from '@tanstack/react-router'
import { createRoom } from '@/rooms/rooms.server'

export const Route = createFileRoute('/api/rooms/')({
  server: {
    handlers: {
      POST: async () => Response.json({ roomId: await createRoom() }, { status: 201 }),
    },
  },
})
