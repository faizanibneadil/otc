import { createFileRoute, Link } from '@tanstack/react-router'
import { LegalPage, LegalSection } from '@/components/LegalPage'

export const Route = createFileRoute('/how-it-works')({
  head: () => ({
    meta: [
      { title: 'How Temporary Chat Rooms Work | OTC' },
      {
        name: 'description',
        content:
          'How to open a temporary chat room without an account, invite people with a room ID, and what happens to the messages when the room closes.',
      },
    ],
  }),
  component: HowItWorksPage,
})

function HowItWorksPage() {
  return (
    <LegalPage
      title="How it works"
      intro="OTC (One Time Chat) gives you a temporary chat room in your browser. You share its ID, talk, and the room closes by itself."
    >
      <LegalSection title="How to start a temporary chat">
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          <li>
            Press Create room on the <Link to="/">home page</Link>. There is no account to make and
            nothing to install.
          </li>
          <li>
            Send the room ID or the link to the people you want in the chat. You can also read the
            ID out on a call, because it is only 10 letters and numbers.
          </li>
          <li>They open the link, or type the ID on the home page and press Join room.</li>
        </ol>
        <p>
          Nobody is asked for a name, an email address or a phone number. The room shows how many
          people are in it, but not who they are.
        </p>
      </LegalSection>

      <LegalSection title="When does a chat room close?">
        <p>
          A room closes after five minutes without a message. Every message starts those five
          minutes again, but no room stays open for longer than one hour after it was created. If
          you need more time, create a new room and share the new ID.
        </p>
      </LegalSection>

      <LegalSection title="What happens to the messages?">
        <p>
          They are deleted when the room closes, and the ID stops working, so nobody can open the
          room again. Our hosting provider, Cloudflare, may keep recovery copies for up to 30 days.
          The <Link to="/privacy">Privacy Policy</Link> has the details.
        </p>
      </LegalSection>

      <LegalSection title="Who can read a room?">
        <p>
          Anyone who has the room ID, including people who join late. Messages are not end-to-end
          encrypted, so do not send passwords, card numbers or anything else you must keep secret.
        </p>
      </LegalSection>

      <LegalSection title="What people can use it for">
        <ul>
          <li>
            Selling something online: give a buyer a room link and{' '}
            <Link to="/chat-without-phone-number">keep your phone number to yourself</Link>.
          </li>
          <li>
            Getting a group to one decision, such as where to eat or who is driving, with a{' '}
            <Link to="/group-chat-without-app">group chat that needs no app</Link>.
          </li>
          <li>
            Moving a link to your other device:{' '}
            <Link to="/send-text-from-phone-to-pc">send text from your phone to your PC</Link>.
          </li>
          <li>
            Taking questions in a class or at a meetup, in an{' '}
            <Link to="/anonymous-chat-room">anonymous chat room</Link>.
          </li>
          <li>
            Talking about something nobody needs to keep, in a{' '}
            <Link to="/disappearing-messages">chat that deletes itself</Link>.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Does it cost anything?">
        <p>
          No, OTC is free. Rooms are for text and short voice messages, so you cannot send photos or
          files. <Link to="/">Create or join a room</Link>.
        </p>
      </LegalSection>
    </LegalPage>
  )
}
