import { createFileRoute, Link } from '@tanstack/react-router'
import { LegalPage, LegalSection } from '@/components/LegalPage'
import { operator } from '@/lib/operator'

export const Route = createFileRoute('/terms')({
  head: () => ({
    meta: [
      { title: 'Terms and Conditions | OTC' },
      {
        name: 'description',
        content:
          'The rules for using OTC (One Time Chat): what is allowed in a room, when rooms close and what we are responsible for.',
      },
    ],
  }),
  component: TermsPage,
})

function TermsPage() {
  return (
    <LegalPage
      title="Terms and Conditions"
      updated="1 January 2027"
      intro="These are the rules for using OTC. By creating or joining a room, you agree to them. If you do not agree, please do not use OTC."
    >
      <LegalSection title="Who we are">
        <p>
          OTC (One Time Chat) at otc.devslix.com is run by {operator.name}, {operator.country}. In
          these terms, &ldquo;we&rdquo; means {operator.name}. You can reach us at {operator.email}.
        </p>
      </LegalSection>

      <LegalSection title="What OTC does">
        <p>
          OTC gives you temporary chat rooms for text and voice messages. It is free and needs no
          account. A room closes when the last person leaves it, or one minute later if they only
          closed the tab or lost the connection. It also closes five minutes after its last message,
          or five minutes after it was created if nobody writes, when someone writes more than the
          500 messages a room can have, and always one hour after it was created. Its messages are
          then deleted and cannot be opened again by anyone who was in it, so copy what you need
          before that. Our hosting provider may keep recovery copies for up to 30 days.
        </p>
      </LegalSection>

      <LegalSection title="Who can use it">
        <p>
          You must be at least 13 years old, or older if the law in your country requires it to
          agree to these terms yourself.
        </p>
      </LegalSection>

      <LegalSection title="Rooms are not private spaces">
        <p>
          The home page shows the name of every open room. Anyone can join a public room, read every
          message still in it and copy what they see. A private room asks for the PIN its creator
          chose, but anyone who has the PIN can enter and pass it on. We do not check who people
          are. Do not send passwords, card numbers or other secrets. Messages are not end-to-end
          encrypted.
        </p>
      </LegalSection>

      <LegalSection title="What is not allowed">
        <p>Do not use OTC to:</p>
        <ul>
          <li>break the law, or help someone else break it</li>
          <li>threaten, harass or defraud people, or pretend to be someone else to harm them</li>
          <li>share sexual content involving minors, or contact minors for sexual purposes</li>
          <li>share someone&rsquo;s private information without their permission</li>
          <li>share content you have no right to share</li>
          <li>send spam, malware or links to them</li>
          <li>give a room a name that breaks these rules, because everyone can see it</li>
          <li>
            get around the sending limits, overload the service, or enter private rooms by guessing
            their PINs
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Your messages">
        <p>
          You are responsible for what you write or say, and it stays yours. You allow us to store
          your messages and show them to the people in the room, only as needed to run the chat.
        </p>
        <p>
          We do not review messages before they appear. To report abuse, write to {operator.email}{' '}
          with the room name and the time, as soon as you can, because rooms delete themselves. We
          may block access or pass information to authorities when these terms are broken or the law
          requires it.
        </p>
      </LegalSection>

      <LegalSection title="Advertising">
        <p>
          OTC may show ads to pay for the service. Advertisers are responsible for their ads and for
          the sites these link to. The <Link to="/privacy">Privacy Policy</Link> says which ads are
          used and what they mean for your data.
        </p>
      </LegalSection>

      <LegalSection title="No guarantees">
        <p>
          OTC is provided as it is. It may be interrupted, contain errors or lose messages, and we
          may change or stop it at any time. Do not rely on it for emergencies or for anything that
          must not be lost.
        </p>
        <p>
          As far as the law allows, we are not liable for what people write in rooms, for lost
          messages, or for indirect damage from using OTC or being unable to use it. Nothing in
          these terms limits liability or consumer rights that the law does not allow us to limit.
        </p>
      </LegalSection>

      <LegalSection title="Law and changes">
        <p>
          The law of {operator.country} applies to these terms. If you are a consumer, you also keep
          the protection of the mandatory laws of the country you live in.
        </p>
        <p>
          We may update these terms. The date at the top shows the latest version, and it applies to
          rooms you use after that date.
        </p>
      </LegalSection>
    </LegalPage>
  )
}
