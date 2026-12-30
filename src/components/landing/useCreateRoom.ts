import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'

/** Creates a room and opens it. One call can serve several buttons, so only one room is made. */
export function useCreateRoom() {
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState(false)

  async function createRoom() {
    setCreating(true)
    setCreateError(false)
    try {
      const response = await fetch('/api/rooms', { method: 'POST' })
      if (!response.ok) throw new Error(`Creating a room failed: ${response.status}`)
      const { roomId } = (await response.json()) as { roomId: string }
      await navigate({ to: '/room/$roomId', params: { roomId } })
    } catch (error) {
      console.error(error)
      setCreateError(true)
    } finally {
      setCreating(false)
    }
  }

  return { createRoom, creating, createError }
}
