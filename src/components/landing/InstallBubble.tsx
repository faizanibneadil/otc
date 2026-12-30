import { EllipsisIcon, ShareIcon } from 'lucide-react'
import { useReducer, useRef, useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/button'

/** Chromium only, so TypeScript does not know it */
type InstallPromptEvent = Event & { prompt: () => Promise<unknown> }

declare global {
  interface Window {
    /** Set by the inline script in __root.tsx while the browser is ready to install OTC */
    installPrompt?: InstallPromptEvent
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener('beforeinstallprompt', onChange)
  window.addEventListener('appinstalled', onChange)
  return () => {
    window.removeEventListener('beforeinstallprompt', onChange)
    window.removeEventListener('appinstalled', onChange)
  }
}

/** An iPhone or iPad, outside the installed app. An iPad says it is a Mac, but a Mac has no touch screen. */
function isIosBrowser() {
  const { userAgent, maxTouchPoints } = navigator
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Mac/.test(userAgent) && maxTouchPoints > 1)
  return ios && !matchMedia('(display-mode: standalone)').matches
}

/**
 * Floating button that installs OTC as an app. Apple lets no website start this, so an iPhone gets
 * the steps instead. Shows nothing in the installed app and in browsers that cannot install.
 */
export function InstallBubble() {
  const installPrompt = useSyncExternalStore(
    subscribe,
    () => window.installPrompt,
    () => undefined,
  )
  const ios = useSyncExternalStore(subscribe, isIosBrowser, () => false)
  const [, rerender] = useReducer((count: number) => count + 1, 0)
  const stepsRef = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)

  if (!installPrompt && !ios) return null

  async function install() {
    if (!installPrompt) {
      stepsRef.current!.showModal()
      // Otherwise "Got it" gets the focus, and steps that don't fit open scrolled to the end
      titleRef.current!.focus()
      return
    }
    try {
      await installPrompt.prompt()
    } catch {
      // Each prompt works once. After a Cancel the browser sends a new one; if it didn't, this
      // button can do nothing more.
      if (window.installPrompt === installPrompt) window.installPrompt = undefined
      rerender()
    }
  }

  return (
    <>
      {/* Sticky and last on the page: it floats, but at the end it rests below the footer links */}
      <aside
        data-install-bubble
        aria-label="Install OTC"
        className="pointer-events-none sticky bottom-0 flex justify-center p-4 sm:justify-end"
      >
        <div className="pointer-events-auto flex animate-in items-center gap-3 rounded-4xl border-2 border-primary-foreground bg-primary py-1.5 pr-1.5 pl-4 text-sm font-medium text-primary-foreground shadow-xl shadow-black/30 duration-300 fade-in slide-in-from-bottom-4 motion-reduce:animate-none">
          Get the OTC app
          <Button
            variant="secondary"
            size="lg"
            className="-scroll-mb-32 focus-visible:ring-foreground"
            onClick={install}
          >
            Install
          </Button>
        </div>
      </aside>

      {ios && (
        <dialog
          ref={stepsRef}
          aria-labelledby="install-title"
          {...{ closedby: 'any' }}
          className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-[2rem] bg-card p-6 text-card-foreground shadow-xl backdrop:bg-black/50"
        >
          <h1
            ref={titleRef}
            tabIndex={-1}
            id="install-title"
            className="outline-none font-heading text-2xl font-bold tracking-tight"
          >
            Add OTC to your Home Screen
          </h1>
          <ol className="mt-4 flex list-decimal flex-col gap-3 pl-5">
            <li>
              Tap <ShareIcon aria-hidden="true" className="inline size-5 align-text-bottom" />{' '}
              <strong>Share</strong> in your browser. If you don&apos;t see it, tap{' '}
              <EllipsisIcon
                aria-label="the three dots"
                className="inline size-5 align-text-bottom"
              />{' '}
              first.
            </li>
            <li>
              Scroll down and tap <strong>Add to Home Screen</strong>.
            </li>
            <li>
              Tap <strong>Add</strong>.
            </li>
          </ol>
          <p className="mt-4 text-sm wrap-break-word text-muted-foreground">
            Not in the list? Open otc.devslix.com in Safari and try there.
          </p>
          <form method="dialog" className="mt-6">
            <Button type="submit" size="xl" className="w-full">
              Got it
            </Button>
          </form>
        </dialog>
      )}
    </>
  )
}
