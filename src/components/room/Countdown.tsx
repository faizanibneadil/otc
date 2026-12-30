import { useEffect, useReducer } from 'react'

type CountdownProps = { closesAt: number; onClose: () => void }

/** Counts down to `closesAt`, then ends the screen itself: the room can report its end 10 seconds late. */
export function Countdown({ closesAt, onClose }: CountdownProps) {
  const [, tick] = useReducer((ticks: number) => ticks + 1, 0)
  const secondsLeft = Math.max(0, Math.round((closesAt - Date.now()) / 1000))

  useEffect(() => {
    const timer = setInterval(() => {
      tick()
      // One second of grace for a last message that is still on its way and extends the room
      if (Date.now() > closesAt + 1000) onClose()
    }, 1000)
    return () => clearInterval(timer)
  }, [closesAt, onClose])

  return (
    <span className="text-muted-foreground tabular-nums">
      <span className="max-sm:sr-only">Closes in </span>
      {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
    </span>
  )
}
