import { createFileRoute, Link } from '@tanstack/react-router'
import { LegalPage, LegalSection } from '@/components/LegalPage'
import { operator } from '@/lib/operator'

export const Route = createFileRoute('/privacy')({
  head: () => ({
    meta: [
      { title: 'Privacy Policy | OTC' },
      {
        name: 'description',
        content:
          'What OTC (One Time Chat) keeps when you use a temporary chat room, for how long, and who can see it.',
      },
    ],
  }),
  component: PrivacyPage,
})

function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="1 January 2027"
      intro="OTC has no accounts and does not ask for your name. This page says what it does handle, why, and for how long."
    >
      <LegalSection title="Who is responsible">
        <p>
          OTC (One Time Chat) at otc.devslix.com is run by {operator.name}, {operator.country}. For
          any question about your data, write to {operator.email}.
        </p>
      </LegalSection>

      <LegalSection title="What you write in a room">
        <p>
          A room gives everyone who joins a random-looking code and a random name, such as
          &ldquo;Sleepy Panda&rdquo;, and stores both. They are how the room and the people in it
          tell each other apart. They are not linked to your real name, an email address or a phone
          number. For each message, the room stores its text, the time it was sent, and the code and
          random name of its sender.
        </p>
        <p>
          Voice messages are different. The browser asks for your permission before it uses the
          microphone, and records only while you record a message. Our server passes the recording
          on to the people who are in the room at that moment and does not store it. The room only
          keeps a note that a voice message was sent, when and by whom. The recording stays in the
          open pages of the people who received it until they close or refresh them.
        </p>
        <p>
          The name of every room with someone in it, and whether it is private, is shown to everyone
          on the home page. Anyone can join a public room, read its messages, including the earlier
          ones, and copy them. A private room stores the PIN its creator chose, lets in only people
          who enter it, and shows it to everyone inside. It also keeps the wrong PINs that someone
          types, so that each one counts once. Messages are encrypted on their way to and from our
          server, but they are not end-to-end encrypted: they are stored in a form that we and our
          hosting provider could technically read. Do not send passwords, card numbers or other
          secrets.
        </p>
        <p>
          A room closes when the last person leaves it, or one minute later if they only closed the
          tab or lost the connection. It also closes five minutes after its last message, or five
          minutes after it was created if nobody writes, and when someone writes more than the 500
          messages a room can have. It always closes one hour after it was created. The room then
          deletes its messages, names and PINs, and it is taken off the home page. Our hosting
          provider keeps a recovery history of the storage for up to 30 days, so deleted messages,
          names, PINs and the IP addresses described below may remain recoverable for that time.
        </p>
      </LegalSection>

      <LegalSection title="Technical data">
        <ul>
          <li>
            <strong>IP address, for limits.</strong> We use it to limit how many rooms can be
            created, how often rooms can be joined and how much can be sent from one connection, so
            that nobody can flood the service. A room keeps the address of the people in it while
            they are connected and for a short time after, and the address of someone who enters a
            wrong PIN until the room closes, so that nobody can guess it. If a connection is cut off
            for flooding OTC with invalid messages, we keep its address for ten minutes after the
            last time, and after several times it cannot join any room until then. Addresses are not
            shown to others in the room.
          </li>
          <li>
            <strong>Server logs.</strong> When our server handles a request, for example when you
            create, open or join a room, a log entry is made with details such as the time, the
            address of the page or room, your IP address, your approximate location based on it, and
            your browser type. Logs do not contain PINs or the text of messages. They are kept for
            up to 7 days, and we use them to find faults and abuse.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="What is stored in your browser">
        <p>
          When you open a room, OTC saves one random key for it in your browser&rsquo;s session
          storage. It lets the room recognise your own messages after you refresh the page. It is
          needed for the chat to work, is different for every room name, and is removed by your
          browser when you close the tab.{' '}
        </p>{' '}
        <p>
          Session storage also holds how far you have scrolled on the pages you visited, so that
          going back returns you to the same place. This stays in your browser and is removed in the
          same way. If you create a private room, the browser also remembers its PIN in the history
          of that tab, so that you get in without typing it again.
        </p>
        <p>
          Your browser also keeps a small OTC script that shows a &ldquo;You&rsquo;re offline&rdquo;
          page when there is no internet. It works the same if you install OTC as an app. It stores
          no messages and nothing about you, and is removed when you clear the site&rsquo;s data.
        </p>
        <p>
          OTC itself sets no cookies and uses no analytics. Our hosting provider may set a cookie
          that is strictly necessary for security, for example to tell people from bots.
        </p>
      </LegalSection>

      <LegalSection title="Advertising">
        <p>
          <strong>OTC shows no ads today, and no advertising cookies are set.</strong> OTC is free,
          and we plan to pay for it with ads. We plan to use Google AdSense on the home page. We
          will not use AdSense inside chat rooms. If we show other ads there, we will first update
          this page to say who provides them.
        </p>
        <p>Once Google ads are switched on, the following will apply to pages that show them:</p>
        <ul>
          <li>
            Third-party vendors, including Google, use cookies to serve ads based on your earlier
            visits to this website or other websites.
          </li>
          <li>
            Google&rsquo;s advertising cookies let Google and its partners serve ads to you based on
            your visits to this site and other sites on the internet.
          </li>
          <li>
            You can opt out of personalised advertising in{' '}
            <a href="https://www.google.com/settings/ads">Google&rsquo;s Ads Settings</a>. You can
            also opt out of some other vendors&rsquo; use of cookies for personalised advertising at{' '}
            <a href="https://www.aboutads.info/choices/">aboutads.info/choices</a>.
          </li>
          <li>
            Google and other ad vendors may receive your IP address and use cookies or similar
            identifiers to show and measure ads and to prevent fraud. Google explains this in{' '}
            <a href="https://policies.google.com/technologies/partner-sites">
              How Google uses information from sites or apps that use our services
            </a>
            .
          </li>
          <li>
            If you are in the European Economic Area, the United Kingdom or Switzerland, we will ask
            for your consent before cookies are used for ads or your data is used to personalise
            them. The consent message will list the companies involved, and you will be able to
            change your mind at any time.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Who receives data">
        <p>
          OTC runs on the servers of a hosting provider, which processes the data on this page to
          host and protect the service. It works worldwide, so your data may be processed outside
          your country. We do not sell your data. We may give data to authorities when the law
          requires it.
        </p>
      </LegalSection>

      <LegalSection title="Your rights">
        <p>
          Where the GDPR or a similar law applies, we process messages and the browser key to
          provide the chat you asked for, and technical data because of our legitimate interest in
          keeping OTC working and safe.
        </p>
        <p>
          Depending on where you live, you may have the right to see, correct or delete your data,
          to receive a copy, to object to its use or to limit it, and to complain to your data
          protection authority. Write to {operator.email} to use these rights. Because there are no
          accounts, we usually cannot tell which messages are yours, so include the room name and
          the time. Some of the data may already be deleted by the time we answer.
        </p>
      </LegalSection>

      <LegalSection title="Children">
        <p>
          OTC is not meant for children under 13, or under the higher age at which people in your
          country can agree to the use of their data themselves.
        </p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>
          When what OTC does with data changes, we update this page and the date at the top. The
          rules for using OTC are in the <Link to="/terms">Terms and Conditions</Link>.
        </p>
      </LegalSection>
    </LegalPage>
  )
}
