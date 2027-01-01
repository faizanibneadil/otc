import { createFileRoute, Link } from '@tanstack/react-router'
import { LegalPage, LegalSection } from '@/components/LegalPage'

export const Route = createFileRoute('/send-text-from-phone-to-pc')({
  head: () => ({
    meta: [
      { title: 'Send Text From Phone to PC Without an App | OTC' },
      {
        name: 'description',
        content:
          'Move a link, an address or a note between your phone and your computer in the browser. No login, no app and no cable. Works between any two devices.',
      },
    ],
  }),
  component: SendTextFromPhoneToPcPage,
})

function SendTextFromPhoneToPcPage() {
  return (
    <LegalPage
      title="Send text from your phone to your PC"
      intro="Open the same room on both devices, paste the text on one and copy it on the other. No login, no app and no cable."
    >
      <LegalSection title="From phone to computer, step by step">
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          <li>
            On the computer, open otc.devslix.com and <Link to="/">create a room</Link>. Choose
            Private and a PIN, or others can read what you send. The room&rsquo;s name is at the top
            of the page.
          </li>
          <li>
            On the phone, open otc.devslix.com, pick the room below the Join button and enter the
            PIN.
          </li>
          <li>
            Paste your text on the phone and press Send. It appears on the computer, where you can
            select and copy it.
          </li>
        </ol>
        <p>
          It works the same way in the other direction, and between an iPhone and a Windows PC or an
          Android phone and a Mac, because both sides only need a browser.
        </p>
      </LegalSection>
      <LegalSection title="What you can send">
        <ul>
          <li>
            Links, addresses, tracking numbers, notes and other plain text, up to 2,000 characters
            in one message. Split longer text into parts.
          </li>
          <li>
            Line breaks are lost when you paste, so a list or a piece of code arrives as one line.
          </li>
          <li>Photos and files cannot be sent.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Do not send passwords this way">
        <p>
          Anyone can read a public room, and messages are not end-to-end encrypted. For passwords,
          use a password manager that runs on both devices. On a shared or public computer, use a
          private window, or delete the page from the browser history when you are done. Closing the
          tab is not enough, because the link in the history opens the room again until it closes:
          one minute after the last device is gone, or five minutes after the last message.
        </p>
      </LegalSection>
      <LegalSection title="If you do this every day">
        <p>
          A tool that keeps both devices connected will save you time. An iPhone and a Mac can share
          a clipboard on their own, and many browsers can send an open page to your other devices
          once you sign in. A room is for the other times: a borrowed computer, a work laptop where
          you cannot install anything, or a device that is not yours.
        </p>
      </LegalSection>
    </LegalPage>
  )
}
