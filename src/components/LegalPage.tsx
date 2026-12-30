import { Footer } from '@/components/landing/Footer'
import { Header } from '@/components/Header'

type LegalPageProps = { title: string; updated?: string; intro: string; children: React.ReactNode }

/** Layout of the text pages: Terms, Privacy and How it works. */
export function LegalPage({ title, updated, intro, children }: LegalPageProps) {
  return (
    <>
      <div className="bg-primary text-primary-foreground">
        <Header className="border-transparent" />
      </div>
      <main className="wrap-break-word">
        <div className="bg-primary text-primary-foreground">
          <div className="mx-auto max-w-3xl px-6 pt-10 pb-14 md:pt-14 md:pb-20">
            <h1 className="font-heading text-5xl font-extrabold tracking-tight text-balance md:text-7xl">
              {title}
            </h1>
            <p className="mt-6 text-lg">{intro}</p>
            {updated && <p className="mt-4 text-sm">Last updated: {updated}</p>}
          </div>
        </div>
        <div className="mx-auto flex max-w-3xl flex-col gap-12 px-6 py-14 md:py-20">{children}</div>
      </main>
      <Footer />
    </>
  )
}

export function LegalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 leading-7 [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:pl-5">
      <h2 className="font-heading text-2xl font-bold tracking-tight text-balance md:text-3xl">
        {title}
      </h2>
      {children}
    </section>
  )
}
