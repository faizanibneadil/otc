import { QuietTimer } from '@/components/landing/QuietTimer'
import { cn } from '@/lib/utils'

const PEOPLE_SPOTS = 24
const PEOPLE_HERE = 15

export function Features() {
  return (
    <section id="features" className="mx-auto w-full max-w-6xl px-6 py-20 md:py-28">
      <h2 className="max-w-3xl font-heading text-4xl font-bold tracking-tight text-balance md:text-5xl">
        Talk now, with nothing to clean up later
      </h2>

      <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Tile
          className="bg-muted md:col-span-2"
          title="Five quiet minutes and the room closes"
          text="Every message starts the clock again. Drag the slider to see what silence does."
        >
          <QuietTimer />
        </Tile>

        <Tile
          className="bg-foreground text-background"
          title="No room outlives the hour"
          text="Even a busy room ends one hour after it was created, and its messages go with it."
        >
          <p className="font-heading text-[clamp(4.5rem,8vw,6.5rem)] leading-none font-extrabold tracking-tight whitespace-nowrap">
            1 hour
          </p>
        </Tile>

        <Tile
          className="bg-primary/10"
          title="One ID lets people in"
          text="Send it on WhatsApp, read it out on a call, or write it on a board."
        >
          <p className="font-heading text-[clamp(2.25rem,4vw,3rem)] leading-none font-bold tracking-tight text-primary">
            k7m2x9p4qd
          </p>
        </Tile>

        <article className="flex flex-col justify-between gap-10 rounded-4xl border p-7">
          <h3 className="font-heading text-4xl font-bold tracking-tight text-balance">
            No sign-up, no phone number, not even a name
          </h3>
          <p className="text-muted-foreground">Open the room and start typing.</p>
        </article>

        <Tile
          className="bg-muted"
          title="Know how many people are in"
          text="The room shows a count of who is there, never a list of members."
        >
          <div aria-hidden="true" className="grid w-fit grid-cols-8 gap-2">
            {Array.from({ length: PEOPLE_SPOTS }, (_, index) => (
              <span
                key={index}
                className={cn(
                  'size-6 rounded-full rounded-bl-sm',
                  index < PEOPLE_HERE ? 'bg-primary' : 'bg-foreground/10',
                )}
              />
            ))}
          </div>
        </Tile>
      </div>
    </section>
  )
}

type TileProps = { title: string; text: string; className?: string; children: React.ReactNode }

function Tile({ title, text, className, children }: TileProps) {
  return (
    <article
      className={cn('flex flex-col justify-between gap-10 rounded-4xl p-7 md:p-8', className)}
    >
      <div>
        <h3 className="font-semibold">{title}</h3>
        <p className="mt-1 max-w-[45ch] opacity-75">{text}</p>
      </div>
      {children}
    </article>
  )
}
