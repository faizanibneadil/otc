import { cn } from '@/lib/utils'

type AdSlotProps = { children?: React.ReactNode; className?: string }

/** Room for an ad, sized to sit between sections. Takes no space until an ad is put inside it. */
export function AdSlot({ children, className }: AdSlotProps) {
  return (
    <aside
      aria-label="Advertisement"
      className={cn(
        'mx-auto flex min-h-[250px] w-full max-w-[970px] items-center justify-center px-6 py-10 empty:hidden md:min-h-[90px]',
        className,
      )}
    >
      {children}
    </aside>
  )
}
