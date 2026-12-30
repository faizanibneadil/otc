import { createFileRoute, useHydrated } from '@tanstack/react-router'
import { AdSlot } from '@/components/AdSlot'
import { Header } from '@/components/Header'
import { Footer } from '@/components/landing/Footer'
import { InstallBubble } from '@/components/landing/InstallBubble'
import { RoomStarter } from '@/components/landing/RoomStarter'
import { useCreateRoom } from '@/components/landing/useCreateRoom'
import { Button } from '@/components/ui/button'
import { SITE_URL } from '@/lib/site'

const title = 'Temporary Chat Rooms, No Sign-Up | OTC One Time Chat'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title },
      { property: 'og:title', content: title },
      {
        // `name` is the site name Google shows above the result. "OTC" alone means too many other things.
        'script:ld+json': {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'One Time Chat',
          alternateName: ['OTC', 'OTC One Time Chat', 'otc.devslix.com'],
          url: `${SITE_URL}/`,
          publisher: { '@type': 'Organization', name: 'DevSlix', url: 'https://devslix.com/' },
        },
      },
    ],
  }),
  component: HomePage,
})

function HomePage() {
  const hydrated = useHydrated()
  const create = useCreateRoom()

  return (
    <>
      {/* One screen high. The equal rows around <main> keep it in the exact centre despite the header. */}
      <div className="grid min-h-svh grid-cols-1 grid-rows-[1fr_auto_1fr] bg-primary bg-[url(/doodles.svg)] text-primary-foreground">
        <Header
          className="flex-wrap self-start border-transparent"
          nav={
            <Button
              variant="outline"
              size="lg"
              className="text-foreground focus-visible:ring-foreground"
              onClick={create.createRoom}
              disabled={!hydrated || create.creating}
              focusableWhenDisabled
            >
              Create room
            </Button>
          }
        />
        <main className="flex flex-col items-center gap-8 px-4 text-center sm:px-6">
          <h1 className="max-w-full font-heading text-4xl font-bold tracking-tight text-balance wrap-break-word md:text-5xl">
            Start a chat that disappears
          </h1>
          <RoomStarter {...create} />
        </main>
      </div>
      <AdSlot />
      <Footer />
      <InstallBubble />
    </>
  )
}
