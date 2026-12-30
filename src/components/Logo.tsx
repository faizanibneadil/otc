import { cn } from '@/lib/utils'

type LogoProps = { compact?: boolean }

/**
 * The speech bubble of the favicon, with "OTC" and who makes it. Takes the text colour around it.
 * `compact` leaves only "OTC" on phones, where a room needs the space.
 */
export function Logo({ compact }: LogoProps) {
  const detail = compact && 'max-sm:hidden'
  return (
    <span className="flex items-center gap-2.5">
      <svg aria-hidden="true" viewBox="2 4 28 26" className={cn('size-9 fill-current', detail)}>
        <rect x="2" y="4" width="28" height="20" rx="8" />
        <path d="M8 22v8l9-7z" />
      </svg>
      <span className="flex flex-col">
        <span className="font-heading text-2xl leading-none font-extrabold tracking-tight">
          OTC
        </span>
        <span className={cn('text-xs', detail)}>by DevSlix</span>
      </span>
    </span>
  )
}
