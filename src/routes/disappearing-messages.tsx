import { createFileRoute, Link } from '@tanstack/react-router'
import { LegalPage, LegalSection } from '@/components/LegalPage'

export const Route = createFileRoute('/disappearing-messages')({
  head: () => ({
    meta: [
      { title: 'Self-Destructing Chat Room Online | OTC' },
      {
        name: 'description',
        content:
          'Start a self-destructing chat room online. The whole room is deleted when everyone has left, or after one hour at most. See what really goes and what can remain.',
      },
    ],
  }),
  component: DisappearingMessagesPage,
})

function DisappearingMessagesPage() {
  return (
    <LegalPage
      title="A chat that deletes itself"
      intro="In most apps you switch on disappearing messages and hope you remembered. Here the whole room goes, for everyone in it, every time."
    >
      <LegalSection title="When the room deletes itself">
        <p>
          A room is deleted when the last person leaves it, after five minutes without a message,
          after 500 messages, and one hour after it was created even if people are still writing.
          The time that is left shows at the top of the room. You do not have to switch anything on,
          and nobody in the room can turn it off.
        </p>
        <p>
          Everything goes at once: the messages of every person, and the room&rsquo;s place on the
          home page. The old link then shows that the room is closed, or a new and empty room if
          someone has used the same name again.
        </p>
      </LegalSection>
      <LegalSection title="What can remain">
        <ul>
          <li>
            Anything a person copied, photographed or saved as a screenshot. No app can stop that,
            and we do not tell you when it happens.
          </li>
          <li>
            Recovery copies at our hosting provider for up to 30 days. People who were in the room
            cannot open them.
          </li>
          <li>
            Server logs with the address of the room and the IP addresses that opened it, for up to
            7 days. They do not contain the messages.
          </li>
          <li>
            The room link in the browser history of the people who opened it. The link no longer
            leads to the chat.
          </li>
        </ul>
      </LegalSection>
      <LegalSection title="Deleted is not the same as encrypted">
        <p>
          Messages in a room are encrypted on their way to our server, but not end-to-end. That is
          fine for a conversation you simply do not want to keep. For something that could harm you
          if it got out, choose an app with end-to-end encryption, such as Signal, which has
          disappearing messages too.
        </p>
      </LegalSection>
      <LegalSection title="What it is good for">
        <p>
          Use it for talk that has no value tomorrow: a surprise party, a quick opinion, a plan for
          tonight. It also works well when you{' '}
          <Link to="/chat-without-phone-number">do not want to give out your phone number</Link>. If
          you will need the answer later, copy it out before the timer ends.
        </p>
        <p>
          <Link to="/">Start a room that deletes itself</Link>.
        </p>
      </LegalSection>
    </LegalPage>
  )
}
