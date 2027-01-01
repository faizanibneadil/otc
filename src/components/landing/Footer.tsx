import { Link } from '@tanstack/react-router'
import { Logo } from '@/components/Logo'

export function Footer() {
  return (
    <footer className="px-6 py-14 md:py-20">
      <div className="mx-auto grid max-w-5xl gap-10 md:grid-cols-[1fr_auto] md:gap-24">
        <div className="flex max-w-[60ch] flex-col gap-4">
          <div className="text-primary">
            <Logo />
          </div>
          <p>
            OTC is short for One Time Chat. Create a temporary chat room, share its name and talk,
            with no sign-up. A room closes after five minutes without a message, and always within
            an hour.
          </p>
          <p className="text-sm text-muted-foreground">
            Anyone can join a public room from the home page and read its messages. A private room needs its PIN. Messages are not end-to-end encrypted.
            They are deleted when the room closes. Our hosting provider, Cloudflare, may keep
            recovery copies for up to 30 days.
          </p>
        </div>

        <nav aria-label="Footer" className="flex flex-col text-sm">
          {/* On the home page itself the router has nowhere to go, so scroll up */}
          <Link to="/" onClick={() => window.scrollTo(0, 0)} className="py-2 hover:underline">
            Create or join a room
          </Link>
          <Link to="/how-it-works" className="py-2 hover:underline">
            How it works
          </Link>
          <Link to="/terms" className="py-2 hover:underline">
            Terms
          </Link>
          <Link to="/privacy" className="py-2 hover:underline">
            Privacy
          </Link>
          <a href="mailto:help@devslix.com" className="py-2 hover:underline">
            help@devslix.com
          </a>
        </nav>
      </div>
    </footer>
  )
}
