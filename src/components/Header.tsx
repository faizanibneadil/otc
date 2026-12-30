import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'

type HeaderProps = {
  nav?: React.ReactNode
  className?: string
}

export function Header({ nav, className }: HeaderProps) {
  return (
    <header
      className={cn(
        'flex items-center justify-between gap-4 border-b border-border px-6 py-4',
        className,
      )}
    >
      <Link to="/" className="flex items-baseline gap-2">
        <span className="font-heading text-2xl font-extrabold tracking-tight">OTC</span>
        <span className="hidden text-sm opacity-85 sm:inline">One Time Chat</span>
      </Link>

      {nav}
    </header>
  )
}
