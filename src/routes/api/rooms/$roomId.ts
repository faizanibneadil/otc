import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { answerSocket, isWithinLimit, networkOf, refusal } from '@/rooms/network.server'
import { BLOCKED_CODE, MAX_KEY_LENGTH, parseRoomId } from '@/rooms/protocol'
import { getFloodGuard, getRoom } from '@/rooms/rooms.server'

export const Route = createFileRoute('/api/rooms/$roomId')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
          return new Response('Expected a WebSocket', { status: 426 })
        }
        const roomId = parseRoomId(params.roomId)
        if (!roomId) return new Response('Not a room name', { status: 404 })
        const key = new URL(request.url).searchParams.get('_pk')
        if (key && new TextEncoder().encode(key).length > MAX_KEY_LENGTH) {
          return new Response('_pk is too long', { status: 400 })
        }
        const network = networkOf(request)
        if (!(await isWithinLimit(env.JOIN_LIMIT, network))) {
          return new Response('Too many joins', { status: 429, headers: { 'Retry-After': '60' } })
        }
        const blockedFor = network ? await getFloodGuard(network).blockedFor() : 0
        if (blockedFor > 0) return answerSocket(refusal(BLOCKED_CODE, `${blockedFor}`))
        return answerSocket(await getRoom(roomId).fetch(request))
      },
    },
  },
})
