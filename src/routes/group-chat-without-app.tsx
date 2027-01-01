import { createFileRoute, Link } from '@tanstack/react-router'
import { LegalPage, LegalSection } from '@/components/LegalPage'

export const Route = createFileRoute('/group-chat-without-app')({
  head: () => ({
    meta: [
      { title: 'Temporary Group Chat Without an App | OTC' },
      {
        name: 'description',
        content:
          'Start a temporary group chat in the browser. Nobody installs an app or makes an account, and there is no old group left on anyone’s phone afterwards.',
      },
    ],
  }),
  component: GroupChatWithoutAppPage,
})

function GroupChatWithoutAppPage() {
  return (
    <LegalPage
      title="Group chat without an app"
      intro="Share one link, and the whole group can write from any phone or computer with a browser. When you are done, no group is left behind."
    >
      <LegalSection title="How to start the group">
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          <li>
            <Link to="/">Create a room</Link>. Choose Private and a PIN if only your group should
            get in, because anyone can join a public room from the home page.
          </li>
          <li>
            Press Copy link at the top (a chain icon on small phones) and send the link to everyone,
            with the PIN, by any app, email or text message. It does not matter if they all use
            different apps.
          </li>
          <li>
            If people are standing next to you, tell them the room name instead. They find it on the
            home page.
          </li>
        </ol>
        <p>People who join late see what was said before, up to the last 500 messages.</p>
      </LegalSection>
      <LegalSection title="Good reasons for a group that ends">
        <ul>
          <li>
            Deciding where to eat tonight with friends of friends who do not have each other&rsquo;s
            numbers.
          </li>
          <li>Finding each other at a station, a concert or an airport.</li>
          <li>Sorting out who drives and who brings what, an hour before you leave.</li>
          <li>
            Working on one problem with people from different companies, who do not share a work
            chat.
          </li>
        </ul>
      </LegalSection>
      <LegalSection title="What to know before you invite everyone">
        <ul>
          <li>
            The room closes when everyone has left, after five minutes without a message, and always
            one hour after it was created. <Link to="/how-it-works">How it works</Link> explains the
            timer.
          </li>
          <li>
            There are no push notifications. A new message plays a sound, but only while the room is
            open.
          </li>
          <li>
            There is no admin who can remove someone. If the PIN reaches the wrong person, start a
            new room with another one.
          </li>
          <li>
            One person can send up to 10 messages in 10 seconds. After that, the room asks them to
            wait a moment.
          </li>
        </ul>
      </LegalSection>
      <LegalSection title="When a normal group is better">
        <p>
          Keep using a messaging app for a family group, a club or a trip that takes days. You will
          want the history, the photos and the notifications there.
        </p>
      </LegalSection>
    </LegalPage>
  )
}
