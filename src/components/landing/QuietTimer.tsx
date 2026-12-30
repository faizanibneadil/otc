import { useId, useState } from 'react'
import { Slider } from '@/components/ui/slider'

const IDLE_MINUTES = 5

/** Drag the time since the last message and watch the room run out. */
export function QuietTimer() {
  const labelId = useId()
  const [quietMinutes, setQuietMinutes] = useState(1.5)
  const secondsLeft = Math.round((IDLE_MINUTES - quietMinutes) * 60)
  const clock = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <p className="font-heading text-[clamp(5rem,13vw,10rem)] leading-none font-extrabold tracking-tight tabular-nums">
          {secondsLeft > 0 ? clock : 'Closed'}
        </p>
        <p
          aria-hidden="true"
          style={{ opacity: secondsLeft / (IDLE_MINUTES * 60) }}
          className="rounded-3xl bg-primary px-5 py-3 text-primary-foreground"
        >
          See you there!
        </p>
      </div>
      <p id={labelId} className="mt-6 text-sm text-muted-foreground">
        Minutes since the last message
      </p>
      <Slider
        aria-labelledby={labelId}
        value={quietMinutes}
        onValueChange={setQuietMinutes}
        getAriaValueText={() =>
          `${quietMinutes} minutes, ${secondsLeft > 0 ? `room closes in ${clock}` : 'room closed'}`
        }
        max={IDLE_MINUTES}
        step={0.25}
      />
    </div>
  )
}
