import { createFileRoute, Link } from '@tanstack/react-router'
import { LegalPage, LegalSection } from '@/components/LegalPage'

export const Route = createFileRoute('/chat-without-phone-number')({
  head: () => ({
    meta: [
      { title: 'Chat Without Giving Your Phone Number | OTC' },
      {
        name: 'description',
        content:
          'Talk to a buyer, a seller or someone you just met without sharing your phone number. Send a room link, agree on the details, and the room closes by itself.',
      },
    ],
  }),
  component: ChatWithoutPhoneNumberPage,
})

function ChatWithoutPhoneNumberPage() {
  return (
    <LegalPage
      title="Chat without giving your phone number"
      intro="Send someone a link instead of your number. You both get a chat room, and neither of you ends up in the other&rsquo;s contacts."
    >
      <LegalSection title="Why not just share your number?">
        <p>
          Once a stranger has your number, you cannot take it back. They can call you, message you
          long after the sale is done and search for your number elsewhere. A room link stops
          working when the room closes.
        </p>
      </LegalSection>
      <LegalSection title="How to do it with a buyer or a seller">
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          <li>
            <Link to="/">Create a room</Link> when you are both ready to talk, and keep it open,
            because a room closes when nobody is in it. Choose Private and a PIN, or any visitor of
            the home page can join.
          </li>
          <li>
            Press Copy link at the top of the room (a chain icon on small phones), and paste the
            link where you already talk, such as the messages of the website with the ad. Send the
            PIN with it.
          </li>
          <li>Agree on the price, the place and the time.</li>
          <li>
            Write down what you agreed. The messages are deleted when the room closes, at most one
            hour after it was created.
          </li>
        </ol>
      </LegalSection>
      <LegalSection title="Stay safe when you deal with a stranger">
        <ul>
          <li>
            Neither of you can prove who you are in a room, so a stranger who says they are the
            seller may be someone else. Send the link and the PIN only through the ad or profile you
            trust.
          </li>
          <li>
            Never send card numbers, passwords or codes that arrive on your phone. No honest buyer
            needs them.
          </li>
          <li>
            If the website protects payments or settles disputes, keep the deal itself in its own
            messages. A closed room leaves you no record to show.
          </li>
          <li>Meet in a public place, and share your exact address as late as you can.</li>
        </ul>
      </LegalSection>
      <LegalSection title="When a phone number is the better choice">
        <p>
          Use your number or an app when you need to reach the person next week, send photos or make
          a call. A room holds text and short voice messages, and lasts for one hour at most. If you
          mainly want to know who can see what, read about{' '}
          <Link to="/anonymous-chat-room">anonymous chat rooms</Link>.
        </p>
      </LegalSection>
    </LegalPage>
  )
}
