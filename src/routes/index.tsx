import { createFileRoute } from '@tanstack/react-router'
import { AdSlot } from '@/components/AdSlot'
import { Faq } from '@/components/landing/Faq'
import { Features } from '@/components/landing/Features'
import { Footer } from '@/components/landing/Footer'
import { HeroPreview } from '@/components/landing/HeroPreview'
import { RoomStarter } from '@/components/landing/RoomStarter'
import { UseCases } from '@/components/landing/UseCases'
import { Wordmark } from '@/components/landing/Wordmark'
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
      <main>
        <section className="flex flex-col items-center gap-6 overflow-hidden bg-primary px-4 pt-10 text-center text-primary-foreground sm:px-6 md:pt-12">
          <Wordmark />
          <h1 className="font-heading text-4xl font-bold tracking-tight text-balance md:text-5xl">
            Start a chat that disappears
          </h1>
          <p className="max-w-3xl text-lg text-balance">
            One Time Chat gives you a room and an ID to share. It closes after five minutes without
            a message.
          </p>
          <RoomStarter />
          <div className="mt-4 w-full">
            <HeroPreview />
          </div>
        </section>

        <Features />
        <AdSlot />
        <UseCases />
        <AdSlot />
        <Faq />

        <section className="flex flex-col items-center gap-10 bg-primary px-4 py-20 text-center text-primary-foreground sm:px-6 md:py-28">
          <h2 className="max-w-4xl font-heading text-4xl font-bold tracking-tight text-balance md:text-5xl">
            Say it now. In an hour, the room is gone.
          </h2>
          <RoomStarter />
        </section>
      </main>
      <Footer />
    </>
  )
}
