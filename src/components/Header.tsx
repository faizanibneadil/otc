import { Link } from '@tanstack/react-router'
import { Logo } from '@/components/Logo'
import { cn } from '@/lib/utils'

type HeaderProps = {
  nav?: React.ReactNode
  className?: string
  compact?: boolean
}

export function Header({ nav, className, compact }: HeaderProps) {
  return (
    <header
      className={cn(
        'flex items-center justify-between gap-4 border-b border-border px-6 py-4',
        className,
      )}
    >
      <Link to="/">
        <Logo compact={compact} />
      </Link>

      {nav}
    </header>
  )
}
