import { Mic, Pause, Play, User } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn, formatTime } from '@/lib/utils'
import type { Voice } from '@/rooms/protocol'

const SPEEDS = [1, 1.5, 2]
/** Shown until the recording is measured, and if this browser cannot do that. */
const FLAT_WAVE = Array<number>(36).fill(0)

type VoiceMessageProps = { voice: Voice; sentAt: number; mine: boolean }

/** Laid out like a voice message in WhatsApp. */
export function VoiceMessage({ voice: { audio, seconds }, sentAt, mine }: VoiceMessageProps) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [src, setSrc] = useState<string>()
  const [wave, setWave] = useState(FLAT_WAVE)
  const [playing, setPlaying] = useState(false)
  const [position, setPosition] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [failed, setFailed] = useState(false)

  // Safari does not reliably play long data URLs, so the recording becomes a file in memory
  useEffect(() => {
    const [type, base64] = audio.replace('data:', '').split(';base64,')
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
    const url = URL.createObjectURL(new Blob([bytes], { type }))
    setSrc(url)
    measureWave(bytes.buffer).then(setWave, () => {})
    return () => URL.revokeObjectURL(url)
  }, [audio])

  // The audio element reports its position only about four times a second, which looks jumpy
  useEffect(() => {
    if (!playing) return
    let frame = requestAnimationFrame(function update() {
      setPosition(audioRef.current!.currentTime)
      frame = requestAnimationFrame(update)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing])

  function toggle() {
    const player = audioRef.current!
    if (playing) return player.pause()
    document.querySelectorAll('audio').forEach((other) => other.pause())
    // A failure is reported by onError
    player.play().catch(() => {})
  }

  function changeSpeed() {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]
    audioRef.current!.playbackRate = next
    setSpeed(next)
  }

  if (failed) return <i>Voice message. This browser cannot play it.</i>

  const played = Math.min(position / seconds, 1)
  const started = playing || position > 0

  return (
    <div dir="ltr" className="flex h-13 w-72 max-w-full items-center gap-1.5">
      <audio
        ref={audioRef}
        src={src}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPosition(0)}
        onError={() => setFailed(true)}
      />
      {/* The same width for both, so that nothing moves when playing starts */}
      <div className={cn('flex w-11 shrink-0 justify-center', !mine && 'order-last')}>
        {started ? (
          <button
            type="button"
            aria-label={`Playback speed: ${speed}`}
            onClick={changeSpeed}
            className={cn(
              'h-7 w-full cursor-pointer rounded-full text-sm font-medium outline-current focus-visible:outline-2 focus-visible:outline-offset-2',
              mine ? 'bg-primary-foreground text-primary' : 'bg-primary text-primary-foreground',
            )}
          >
            {speed}×
          </button>
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              'relative flex size-11 items-center justify-center rounded-full',
              mine ? 'bg-primary-foreground text-primary' : 'bg-primary text-primary-foreground',
            )}
          >
            <User className="size-6 fill-current" />
            <span
              className={cn(
                'absolute bottom-0 rounded-full p-0.5',
                mine
                  ? '-right-1 bg-primary text-primary-foreground'
                  : '-left-1 bg-card text-primary',
              )}
            >
              <Mic className="size-3.5" />
            </span>
          </span>
        )}
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        // The icon is smaller than the button: without this it would be too far from the edge
        className={cn('hover:bg-current/10 hover:text-current', !mine && '-ml-1.5')}
        onClick={toggle}
      >
        {playing ? (
          <Pause className="size-6 fill-current" />
        ) : (
          <Play className="size-6 fill-current" />
        )}
      </Button>
      <div className="relative min-w-0 flex-1">
        <div className={cn('relative h-6', !mine && 'text-primary')}>
          {/* Invisible on top of the wave: it does the dragging, the keyboard and screen readers */}
          <input
            type="range"
            aria-label="Position in the voice message"
            aria-valuetext={formatTime(position)}
            min={0}
            max={seconds}
            step={0.1}
            value={position}
            onChange={({ target }) => {
              audioRef.current!.currentTime = target.valueAsNumber
              setPosition(target.valueAsNumber)
            }}
            className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0"
          />
          <div
            aria-hidden="true"
            className="flex size-full items-center gap-px rounded-md outline-current peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2"
          >
            {wave.map((height, index) => (
              <span
                key={index}
                className={cn(
                  'min-h-[3px] flex-1 rounded-full bg-current',
                  (index + 0.5) / wave.length > played &&
                    (mine ? 'opacity-50' : 'bg-muted-foreground opacity-60'),
                )}
                style={{ height: `${height * 85}%` }}
              />
            ))}
          </div>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 size-3 -translate-1/2 rounded-full bg-current"
            style={{ left: `${played * 100}%` }}
          />
        </div>
        {/* Outside the layout, so that the wave itself is in the middle of the bubble */}
        <div className="absolute inset-x-0 top-full flex justify-between pt-0.5 text-xs leading-none tabular-nums">
          <span>{formatTime(started ? position : seconds)}</span>
          <time dateTime={new Date(sentAt).toISOString()}>
            {new Date(sentAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
          </time>
        </div>
      </div>
    </div>
  )
}

/** How loud the recording is over time, as heights from 0 to 1. */
async function measureWave(recording: ArrayBuffer) {
  // The low sample rate keeps a long recording small in memory
  const decoded = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(recording)
  const samples = decoded.getChannelData(0)
  const size = samples.length / FLAT_WAVE.length
  const loudness = FLAT_WAVE.map((_, index) => {
    const part = samples.subarray(Math.floor(index * size), Math.floor((index + 1) * size))
    return Math.sqrt(part.reduce((sum, sample) => sum + sample * sample, 0) / (part.length || 1))
  })
  const loudest = Math.max(...loudness) || 1
  return loudness.map((value) => value / loudest)
}
