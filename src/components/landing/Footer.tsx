import { Link } from '@tanstack/react-router'

export function Footer() {
  return (
    <footer className="py-8">
      <div className="mx-auto flex max-w-6xl flex-wrap items-baseline justify-between gap-x-8 gap-y-4 px-6">
        <span className="font-heading text-2xl font-extrabold tracking-tight">OTC</span>
        <div className="flex flex-wrap items-baseline gap-x-6 text-sm text-muted-foreground">
          <Link to="/terms" className="py-2 hover:underline">
            Terms
          </Link>
          <Link to="/privacy" className="py-2 hover:underline">
            Privacy
          </Link>
          <p>A DevSlix product</p>
        </div>
      </div>
    </footer>
  )
}
