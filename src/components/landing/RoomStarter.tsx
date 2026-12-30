import { useHydrated, useNavigate } from '@tanstack/react-router'
import { type FormEvent, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { parseRoomId } from '@/rooms/protocol'

/** Create a new room, or join one with its ID. Both open `/room/<id>`. */
export function RoomStarter() {
  const navigate = useNavigate()
  // A press does nothing until the JavaScript has loaded, so the buttons look disabled until then
  const hydrated = useHydrated()
  const inputId = useId()
  const errorId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState(false)
  const [joinError, setJoinError] = useState(false)

  const openRoom = (roomId: string) => navigate({ to: '/room/$roomId', params: { roomId } })

  async function createRoom() {
    setCreating(true)
    setCreateError(false)
    try {
      const response = await fetch('/api/rooms', { method: 'POST' })
      if (!response.ok) throw new Error(`Creating a room failed: ${response.status}`)
      const { roomId } = (await response.json()) as { roomId: string }
      await openRoom(roomId)
    } catch (error) {
      console.error(error)
      setCreateError(true)
    } finally {
      setCreating(false)
    }
  }

  function joinRoom(event: FormEvent) {
    event.preventDefault()
    const roomId = parseRoomId(inputRef.current!.value)
    setJoinError(!roomId)
    if (roomId) openRoom(roomId)
    else inputRef.current!.focus()
  }

  return (
    <div className="w-full max-w-2xl rounded-[2rem] bg-card p-3 text-left text-card-foreground shadow-xl shadow-black/15">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <Button
          size="xl"
          onClick={createRoom}
          disabled={!hydrated || creating}
          focusableWhenDisabled
        >
          {creating ? 'Creating room…' : 'Create a new room'}
        </Button>
        <span className="text-center text-sm text-muted-foreground">or</span>
        <form onSubmit={joinRoom} noValidate className="flex min-w-0 flex-1 gap-2">
          <label htmlFor={inputId} className="sr-only">
            Room ID
          </label>
          <Input
            ref={inputRef}
            id={inputId}
            name="room"
            placeholder="Room ID"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={joinError}
            aria-describedby={joinError ? errorId : undefined}
            onChange={() => setJoinError(false)}
            className="room-id h-12 px-5 md:text-base"
          />
          <Button type="submit" size="xl" variant="outline" disabled={!hydrated}>
            Join room
          </Button>
        </form>
      </div>
      <div role="alert" className="px-3 text-sm text-destructive">
        {joinError && (
          <p id={errorId} className="pt-3">
            That isn&apos;t a room ID. It has 10 letters and numbers, like{' '}
            <span className="room-id">k7m2x9p4qd</span>.
          </p>
        )}
        {createError && (
          <p className="pt-3">
            The room could not be created. Check your connection, wait a minute and try again.
          </p>
        )}
      </div>
    </div>
  )
}
