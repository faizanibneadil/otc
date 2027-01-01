import { createFileRoute, Link } from '@tanstack/react-router'
import { LegalPage, LegalSection } from '@/components/LegalPage'

export const Route = createFileRoute('/how-it-works')({
  head: () => ({
    meta: [
      { title: 'How Temporary Chat Rooms Work | OTC' },
      {
        name: 'description',
        content:
          'How to open a temporary chat room without an account, invite people by name, link or PIN, and what happens to the messages when the room closes.',
      },
    ],
  }),
  component: HowItWorksPage,
})

function HowItWorksPage() {
  return (
    <LegalPage
      title="How it works"
      intro="OTC (One Time Chat) gives you a temporary chat room in your browser. You share its name, talk, and the room closes by itself."
    >
      <LegalSection title="How to start a temporary chat">
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          <li>
            Press Create room on the <Link to="/">home page</Link>. There is no account to make and
            nothing to install. Give the room a name, or leave it empty for a random one.
          </li>
          <li>
            Choose public or private. Anyone can join a public room. For a private one you choose a
            6-digit PIN, and people need it to get in. After four wrong PINs they have to wait ten
            minutes.
          </li>
          <li>
            Tell people the name or send them the link, and the PIN if there is one. They find the
            room on the home page, or open the link.
          </li>
        </ol>
        <p>
          Nobody is asked for a name, an email address or a phone number. The room shows how many
          people are in it, but not who they are.
        </p>
      </LegalSection>

      <LegalSection title="When does a chat room close?">
        <p>
          A room closes as soon as the last person leaves it. It also closes after five minutes
          without a message. Every message starts those five minutes again, but no room stays open
          for longer than one hour after it was created. A room can have up to 500 messages, and
          closes when someone writes one more. If you need more, create a new room.
        </p>
        <p>
          Pressing the logo or the back button counts as leaving. If the last person closes the tab,
          refreshes the page or loses the connection, the room leaves the home page at once but
          waits one minute for someone to return. To send the link from another app, keep the room
          open.
        </p>
      </LegalSection>

      <LegalSection title="What happens to the messages?">
        <p>
          They are deleted when the room closes, the room leaves the home page, and nobody can open
          it again. Its name is then free for a new room. Our hosting provider may keep recovery
          copies for up to 30 days. The <Link to="/privacy">Privacy Policy</Link> has the details.
        </p>
      </LegalSection>

      <LegalSection title="Who can read a room?">
        <p>
          Everyone who visits the home page can join a public room and read what was written before.
          In a private room, only people who entered the PIN can read, and the PIN shows above the
          message box so that they can pass it on. The home page shows the names of both kinds, so
          do not put a secret in the name.
        </p>
        <p>
          Messages are not end-to-end encrypted, so do not send passwords, card numbers or anything
          else you must keep secret.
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
