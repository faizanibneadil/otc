import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { isWithinLimit, networkOf } from '@/rooms/network.server'
import { MAX_KEY_LENGTH } from '@/rooms/protocol'
import { getRoom } from '@/rooms/rooms.server'

export const Route = createFileRoute('/api/rooms/$roomId')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
          return new Response('Expected a WebSocket', { status: 426 })
        }
        const key = new URL(request.url).searchParams.get('_pk')
        if (key && new TextEncoder().encode(key).length > MAX_KEY_LENGTH) {
          return new Response('_pk is too long', { status: 400 })
        }
        if (!(await isWithinLimit(env.JOIN_LIMIT, networkOf(request)))) {
          return new Response('Too many joins', { status: 429, headers: { 'Retry-After': '60' } })
        }
        return getRoom(params.roomId).fetch(request)
      },
    },
  },
})
