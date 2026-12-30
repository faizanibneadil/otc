const useCases = [
  {
    title: 'Selling something online',
    description:
      'Give a buyer a room ID instead of your phone number. Agree on the price and the pickup, and neither of you has to save a contact.',
  },
  {
    title: 'Getting a group to one decision',
    description:
      'Where to eat, which film, who is driving. Settle it in ten minutes without adding one more group to everyone’s phone.',
  },
  {
    title: 'Moving a link to your other device',
    description:
      'Open the same room on your laptop and your phone, paste the text on one and copy it from the other.',
  },
  {
    title: 'Asking questions in a class or meetup',
    description:
      'Put the room ID on the screen. People can ask without raising a hand or saying who they are.',
  },
]

export function UseCases() {
  return (
    <section id="use-cases" className="border-t">
      <div className="mx-auto grid w-full max-w-6xl gap-12 px-6 py-20 md:py-28 lg:grid-cols-[2fr_3fr]">
        <h2 className="font-heading text-4xl font-bold tracking-tight text-balance md:text-5xl lg:sticky lg:top-12 lg:self-start">
          For the chats you will never scroll back to
        </h2>

        <dl className="divide-y">
          {useCases.map(({ title, description }) => (
            <div key={title} className="py-7 first:pt-0 last:pb-0">
              <dt className="font-semibold">{title}</dt>
              <dd className="mt-1 max-w-[60ch] text-muted-foreground">{description}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
