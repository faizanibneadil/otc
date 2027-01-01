import { createFileRoute, Link } from '@tanstack/react-router'
import { AdSlot } from '@/components/AdSlot'
import { Header } from '@/components/Header'
import { Footer } from '@/components/landing/Footer'
import { InstallBubble } from '@/components/landing/InstallBubble'
import { OpenRooms } from '@/components/landing/OpenRooms'
import { RoomStarter } from '@/components/landing/RoomStarter'
import { buttonVariants } from '@/components/ui/button'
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
  return (
    <>
      {/* One screen high. The equal rows around <main> keep it in the exact centre despite the header. */}
      <div className="grid min-h-svh grid-cols-1 grid-rows-[1fr_auto_1fr] bg-primary bg-[url(/doodles.svg)] text-primary-foreground">
        <div className="flex flex-col justify-between">
          <Header
            className="flex-wrap border-transparent"
            nav={
              <Link
                to="/create"
                className={buttonVariants({
                  variant: 'outline',
                  size: 'lg',
                  className: 'text-foreground focus-visible:ring-foreground',
                })}
              >
                Create room
              </Link>
            }
          />
          {/* Keeps its height while empty, so nothing moves when the button appears. Uses the header's
              bottom padding, or a phone on its side would not fit it all on one screen. */}
          <div className="-mt-4 flex min-h-15 items-end [@media(max-height:24rem)]:contents justify-center px-4 pb-3 [@media(min-height:40rem)]:pb-6">
            {/* Hidden here and not around it, so that the open iPhone steps survive turning the phone */}
            <InstallBubble className="[@media(max-height:24rem)]:hidden" />
          </div>
        </div>
        <main className="flex flex-col items-center gap-8 px-4 text-center [@media(max-height:25rem)]:gap-4 sm:px-6">
          <h1 className="max-w-full font-heading text-4xl font-bold tracking-tight text-balance wrap-break-word md:text-5xl">
            Start a chat that disappears
          </h1>
          <RoomStarter />
        </main>
        {/* In the last row, so that rooms coming and going move nothing above it */}
        <OpenRooms />
      </div>
      <AdSlot />
      <Footer />
    </>
  )
}
