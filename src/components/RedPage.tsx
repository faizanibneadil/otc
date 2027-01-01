import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { Header } from '@/components/Header'

/** A whole screen for one thing to do: create a room, enter a PIN, or leave a closed room. */
export function RedPage({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-cols-1 grid-rows-[1fr_auto_1fr] bg-primary text-primary-foreground">
      {/* The rows above and below are equally high, which puts the content in the middle of the screen */}
      <Header className="self-start border-transparent" />
      <main className="flex flex-col items-center justify-center gap-6 px-4 py-10 text-center sm:px-6">
        {children}
      </main>
      <LegalNote />
    </div>
  )
}

/** For people who arrive by a room link and never see the home page footer. */
function LegalNote() {
  // New tabs, so that reading them does not leave the page
  return (
    <footer className="self-end px-4 pb-6 text-center text-xs text-balance">
      By using a room, you agree to our{' '}
      <Link to="/terms" target="_blank" className="underline underline-offset-2">
        Terms
      </Link>
      . See our{' '}
      <Link to="/privacy" target="_blank" className="underline underline-offset-2">
        Privacy Policy
      </Link>
      .
    </footer>
  )
}
