import { Pause, Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { formatTime } from '@/lib/utils'
import type { Voice } from '@/rooms/protocol'

export function VoiceMessage({ voice: { audio, seconds } }: { voice: Voice }) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [src, setSrc] = useState<string>()
  const [playing, setPlaying] = useState(false)
  const [position, setPosition] = useState(0)
  const [failed, setFailed] = useState(false)

  // Safari does not reliably play long data URLs, so the recording becomes a file in memory
  useEffect(() => {
    const [type, base64] = audio.replace('data:', '').split(';base64,')
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
    const url = URL.createObjectURL(new Blob([bytes], { type }))
    setSrc(url)
    return () => URL.revokeObjectURL(url)
  }, [audio])

  function toggle() {
    const player = audioRef.current!
    if (playing) return player.pause()
    document.querySelectorAll('audio').forEach((other) => other.pause())
    // A failure is reported by onError
    player.play().catch(() => {})
  }

  if (failed) return <i>Voice message. This browser cannot play it.</i>

  return (
    <div dir="ltr" className="flex w-60 max-w-full items-center gap-2">
      <audio
        ref={audioRef}
        src={src}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={({ currentTarget }) => setPosition(currentTarget.currentTime)}
        onEnded={() => setPosition(0)}
        onError={() => setFailed(true)}
      />
      <Button
        variant="ghost"
        size="icon"
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        className="-ml-2 hover:bg-current/10 hover:text-current"
        onClick={toggle}
      >
        {playing ? (
          <Pause className="size-5 fill-current" />
        ) : (
          <Play className="size-5 fill-current" />
        )}
      </Button>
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
        className="h-8 min-w-0 flex-1 cursor-pointer accent-current"
      />
      <span className="text-sm tabular-nums">{formatTime(position || seconds)}</span>
    </div>
  )
}
