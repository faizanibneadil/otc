import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { answerSocket, isWithinLimit, networkOf } from '@/rooms/network.server'
import { isPin, parseRoomId } from '@/rooms/protocol'
import { createRoom, getLobby } from '@/rooms/rooms.server'

export const Route = createFileRoute('/api/rooms/')({
  server: {
    handlers: {
      // The live list over a WebSocket, or the list as it is now for browsers that block those
      GET: async ({ request }) => {
        if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
          return Response.json(await getLobby().list(), {
            headers: { 'Cache-Control': 'no-store' },
          })
        }
        return answerSocket(await getLobby().fetch(request))
      },
      POST: async ({ request }) => {
        if (!(await isWithinLimit(env.ROOM_CREATION_LIMIT, networkOf(request)))) {
          return new Response('Too many rooms', { status: 429, headers: { 'Retry-After': '60' } })
        }
        const options = parseOptions(await request.text())
        if (!options) return new Response('Invalid name or PIN', { status: 400 })

        const roomId = await createRoom(options.roomId, options.pin)
        if (!roomId) return new Response('Name is taken', { status: 409 })
        return Response.json({ roomId }, { status: 201 })
      },
    },
  },
})

/** Null for anything invalid, so that a room meant to be private never opens as a public one. */
function parseOptions(body: string) {
  let options: { name?: unknown; pin?: unknown } | null
  try {
    options = JSON.parse(body || '{}')
  } catch {
    return null
  }
  const { name, pin } = options ?? {}
  if (pin !== undefined && !isPin(pin)) return null
  if (name === undefined) return { pin }

  const roomId = typeof name === 'string' && parseRoomId(name)
  return roomId ? { roomId, pin } : null
}
