import { createFileRoute } from '@tanstack/react-router'
import { AdSlot } from '@/components/AdSlot'
import { Header } from '@/components/Header'
import { Faq } from '@/components/landing/Faq'
import { Features } from '@/components/landing/Features'
import { Footer } from '@/components/landing/Footer'
import { HeroPreview } from '@/components/landing/HeroPreview'
import { RoomStarter } from '@/components/landing/RoomStarter'
import { UseCases } from '@/components/landing/UseCases'

export const Route = createFileRoute('/')({
  head: () => ({ meta: [{ title: 'OTC — One Time Chat' }] }),
  component: HomePage,
})

function HomePage() {
  return (
    <>
      <div className="bg-primary text-primary-foreground">
        <Header
          className="border-transparent"
          nav={
            <nav className="flex items-center gap-4 text-sm font-medium sm:gap-6">
              <a href="#features" className="py-2 hover:underline">
                Features
              </a>
              <a href="#use-cases" className="py-2 hover:underline">
                Use cases
              </a>
              <a href="#faq" className="py-2 hover:underline">
                FAQ
              </a>
            </nav>
          }
        />
      </div>

      <main>
        <section className="flex flex-col items-center gap-8 overflow-hidden bg-primary px-4 pt-10 text-center text-primary-foreground sm:px-6 md:pt-14">
          <h1 className="max-w-6xl font-heading text-[clamp(3rem,9vw,8rem)] leading-[0.92] font-extrabold tracking-[-0.02em] text-balance">
            Start a chat that disappears
          </h1>
          <p className="max-w-3xl text-lg text-balance">
            Create a room, share its ID and talk. It closes after five minutes without a message.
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
