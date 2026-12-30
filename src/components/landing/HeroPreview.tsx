import { Users } from 'lucide-react'
import { cn } from '@/lib/utils'

const messages = [
  { text: 'Is everyone okay with 7 instead of 6?' },
  { text: 'Works for me', mine: true },
  { text: 'Same. Which gate are we meeting at?' },
  { text: 'Gate 4, next to the tea stall', mine: true },
]

/** An illustration of a chat room, not a real one. It runs off the bottom of the hero. */
export function HeroPreview() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto w-full max-w-4xl rounded-t-[2rem] bg-card text-card-foreground shadow-2xl shadow-black/30"
    >
      <div className="flex items-center justify-between gap-4 border-b px-5 py-4 text-sm md:px-8">
        <span className="room-id font-medium">Room k7m2x9p4qd</span>
        <span className="flex items-center gap-4 text-muted-foreground tabular-nums">
          <span className="flex items-center gap-1.5">
            <Users className="size-4" />4
          </span>
          <span className="hidden sm:inline">Closes in 4:52</span>
        </span>
      </div>
      <div className="flex flex-col gap-2.5 px-5 pt-6 pb-10 md:px-8">
        {messages.map(({ text, mine }, index) => (
          <p
            key={text}
            style={{ animationDelay: `${300 + index * 350}ms` }}
            className={cn(
              'w-fit max-w-[80%] rounded-3xl px-4 py-2.5 text-left fill-mode-backwards motion-safe:animate-in motion-safe:duration-500 motion-safe:fade-in motion-safe:slide-in-from-bottom-4',
              mine ? 'self-end bg-primary text-primary-foreground' : 'bg-muted',
            )}
          >
            {text}
          </p>
        ))}
      </div>
    </div>
  )
}
