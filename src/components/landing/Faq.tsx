import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'

const questions = [
  {
    question: 'How do I invite someone?',
    answer:
      'Create a room and send its ID to anyone you want in it. They paste it into the box on this page and press Join room.',
  },
  {
    question: 'Who can read the messages?',
    answer:
      'Anyone who has the room ID, including people who join late. Messages are not end-to-end encrypted, so do not send passwords, card numbers or anything else you must keep secret.',
  },
  {
    question: 'What happens when a room closes?',
    answer:
      'Its messages are deleted and the ID stops working, so nobody can open the room again. Our hosting provider, Cloudflare, may keep recovery copies for up to 30 days.',
  },
  {
    question: 'Can I keep a room open for longer?',
    answer:
      'Every message gives the room five more minutes, up to one hour in total. After that, create a new room and share the new ID.',
  },
  {
    question: 'Can I send photos or files?',
    answer: 'No. Rooms are for text only.',
  },
  {
    question: 'Does it cost anything?',
    answer: 'No. OTC is free, and there is no account to create.',
  },
]

export function Faq() {
  return (
    <section id="faq" className="border-t">
      <div className="mx-auto grid w-full max-w-6xl gap-12 px-6 py-20 md:py-28 lg:grid-cols-[2fr_3fr]">
        <h2 className="font-heading text-4xl font-bold tracking-tight text-balance md:text-5xl">
          Before you start a room
        </h2>

        {/* hiddenUntilFound keeps closed answers in the HTML for search engines and find in page */}
        <Accordion hiddenUntilFound className="lg:-mt-5">
          {questions.map(({ question, answer }) => (
            <AccordionItem key={question}>
              <AccordionTrigger>{question}</AccordionTrigger>
              <AccordionContent className="max-w-[60ch] text-muted-foreground">
                {answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  )
}
