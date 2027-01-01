import { createFileRoute, Link } from '@tanstack/react-router'
import { LegalPage, LegalSection } from '@/components/LegalPage'

export const Route = createFileRoute('/anonymous-chat-room')({
  head: () => ({
    meta: [
      { title: 'Anonymous Chat Room, No Registration | OTC' },
      {
        name: 'description',
        content:
          'Open an anonymous chat room for the people you invite. No registration, name or email. See what others in the room and the site can see about you.',
      },
    ],
  }),
  component: AnonymousChatRoomPage,
})

function AnonymousChatRoomPage() {
  return (
    <LegalPage
      title="Anonymous chat room"
      intro="Open a room for the people you choose and talk without giving a name, an email address or an account."
    >
      <LegalSection title="What the others in the room see">
        <p>
          Your messages appear under a random name such as &ldquo;Sleepy Panda&rdquo;. The room
          picks it, and nobody else in the room has the same one. It stays the same while your tab
          is open, so people can follow who said what. In a different room you get a new one. There
          is also a count of how many people are in the room, without a list.
        </p>
        <p>
          Nobody in the room sees your IP address, your location or your device. What you write can
          still give you away, so leave out names and places if you want to stay anonymous.
        </p>
      </LegalSection>
      <LegalSection title="What the website can see">
        <p>
          Anonymous does not mean invisible. Like most websites, ours handles your IP address, and
          the server logs keep it for up to 7 days. We use it to limit spam and to find faults. The{' '}
          <Link to="/privacy">Privacy Policy</Link> lists everything we handle. If you need
          protection from a government or an employer, use a tool that is built for that.
        </p>
      </LegalSection>
      <LegalSection title="You choose who is in the room">
        <p>
          Make the room private and choose a PIN, and only people who have the PIN get in. Anyone
          who has it can pass it on, so watch the people count. A public room is open to every
          visitor of the home page, strangers included. The names of both kinds of room are shown
          there, so leave your own name out of it.
        </p>
      </LegalSection>
      <LegalSection title="When anonymous questions help">
        <p>
          In a class, a workshop or a team meeting, some people only ask when their name is not on
          the question. Create a private room, put its name and PIN on the screen, and let everyone
          write from their own phone. Nobody has to install or register anything first.
        </p>
        <p>
          The room closes one hour after you create it, or earlier if nobody writes for five
          minutes, everyone leaves or the room has had 500 messages. For a longer session, open a
          second room at the break. Copy the questions you want to keep before the room closes.
        </p>
      </LegalSection>
      <LegalSection title="What is not allowed">
        <p>
          Being anonymous is not a licence to threaten or harass people. The{' '}
          <Link to="/terms">Terms</Link> say what is not allowed.{' '}
          <Link to="/">Create an anonymous room</Link> when you are ready.
        </p>
      </LegalSection>
    </LegalPage>
  )
}
