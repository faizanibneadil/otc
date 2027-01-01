import { useEffect, useReducer } from 'react'
import { formatTime } from '@/lib/utils'

type CountdownProps = { closesAt: number; onTimeUp: () => void }

/** The time left until `closesAt`. Then calls `onTimeUp`: the room can report its end 10 seconds late. */
export function Countdown({ closesAt, onTimeUp }: CountdownProps) {
  const [, tick] = useReducer((ticks: number) => ticks + 1, 0)
  const secondsLeft = Math.max(0, Math.round((closesAt - Date.now()) / 1000))

  useEffect(() => {
    const timer = setInterval(() => {
      tick()
      // One second of grace for a last message that is still on its way and extends the room
      if (Date.now() > closesAt + 1000) onTimeUp()
    }, 1000)
    return () => clearInterval(timer)
  }, [closesAt, onTimeUp])

  return formatTime(secondsLeft)
}
