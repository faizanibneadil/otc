import { LoaderCircle, Users } from 'lucide-react'
import {
  type FormEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { AdSlot } from '@/components/AdSlot'
import { Header } from '@/components/Header'
import { RedPage } from '@/components/RedPage'
import { InstallBubble } from '@/components/landing/InstallBubble'
import { RoomStarter } from '@/components/landing/RoomStarter'
import { Countdown } from '@/components/room/Countdown'
import { CopyLinkButton } from '@/components/room/CopyLinkButton'
import { MessageList } from '@/components/room/MessageList'
import { PinInput } from '@/components/room/PinInput'
import { RoomAvatar } from '@/components/room/RoomAvatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { isPin, MAX_MESSAGE_LENGTH, roomName } from '@/rooms/protocol'
import { useChatRoom } from '@/rooms/useChatRoom'

type RoomProps = { roomId: string; createdPin?: string }

export function Room({ roomId, createdPin }: RoomProps) {
  const room = useChatRoom(roomId, createdPin)
  const { status, senderId, name, peopleCount, closesAt, draft, waitSeconds } = room
  const scrollerRef = useRef<HTMLDivElement>(null)
  useScrollAnchor(scrollerRef, room.messages)

  if (status === 'ended') return <RoomClosed />
  if (room.pinProblem) {
    return (
      <PinForm
        roomId={roomId}
        problem={room.pinProblem}
        checking={status === 'connecting'}
        onSubmit={room.enterPin}
      />
    )
  }
  // Only until the first connection: a drop during the chat keeps the messages on the screen
  if (!senderId) return <Connecting roomId={roomId} />

  const tooLong = draft.trim().length > MAX_MESSAGE_LENGTH
  const canSend = status === 'open' && !waitSeconds && !tooLong

  function send(event: FormEvent) {
    event.preventDefault()
    if (!canSend) return
    room.send()
    // The list is laid out from the bottom, so 0 is the newest message
    scrollerRef.current?.scrollTo({ top: 0 })
  }

  let notice: ReactNode = null
  if (status === 'connecting') notice = 'Connection lost. Reconnecting…'
  else if (waitSeconds) {
    notice = (
      <>
        You&apos;re sending too fast.{' '}
        {/* Hidden, or a screen reader would read every second out loud */}
        <span aria-hidden="true">Try again in {waitSeconds} sec.</span>
      </>
    )
  } else if (tooLong) notice = `Messages can have up to ${MAX_MESSAGE_LENGTH} characters.`
  else {
    notice = (
      <>
        You are <span className="font-medium">{name}</span>
        {room.pin && (
          <>
            {' '}
            · Room PIN <span className="font-medium select-all">{room.pin}</span>
          </>
        )}
      </>
    )
  }

  return (
    <div className="flex h-dvh flex-col">
      <Header
        compact
        className="border-transparent bg-primary px-4 py-3 text-primary-foreground sm:px-6"
        nav={
          <div className="flex min-w-0 items-center gap-2 text-sm sm:gap-5">
            <h1
              dir="auto"
              title={roomName(roomId)}
              className="room-id truncate font-medium select-all"
            >
              {roomName(roomId)}
            </h1>
            {peopleCount !== undefined && (
              <span className="flex items-center gap-1.5 tabular-nums">
                <Users aria-hidden="true" className="size-4" />
                {peopleCount}{' '}
                <span className="max-sm:sr-only">{peopleCount === 1 ? 'person' : 'people'}</span>
              </span>
            )}
            {closesAt !== undefined && <Countdown closesAt={closesAt} onTimeUp={room.checkEnded} />}
            <CopyLinkButton />
          </div>
        }
      />

      {/* Ads: beside the chat on wide screens, above it on smaller ones. Never AdSense, which bans chat pages. */}
      <AdSlot className="min-h-[50px] shrink-0 border-b p-2 md:min-h-[50px] lg:hidden" />
      {/* The see-through white layer softens the doodles, so that they stay behind the messages */}
      <div className="flex min-h-0 flex-1 justify-center bg-primary/20 bg-[linear-gradient(#fff8,#fff8),url(/doodles.svg)]">
        <AdSlot className="mx-0 w-[192px] shrink-0 p-4 max-lg:hidden xl:w-[332px]" />
        <main className="flex min-w-0 max-w-3xl flex-1 flex-col">
          <InstallBubble className="px-4 pt-3 pb-2 cramped:hidden" />
          <div
            ref={scrollerRef}
            tabIndex={0}
            aria-label="Messages"
            role="region"
            className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-4 outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset sm:px-6"
          >
            <MessageList messages={room.messages} ownId={senderId} />
          </div>

          <form onSubmit={send} className="px-4 pt-3 pb-4 sm:px-6">
            <p role="status" className="px-5 text-sm not-empty:pb-2">
              {notice}
            </p>
            <div className="flex gap-2">
              <Input
                autoFocus
                aria-label="Message"
                placeholder="Message"
                name="message"
                dir="auto"
                autoComplete="off"
                enterKeyHint="send"
                value={draft}
                onChange={(event) => room.setDraft(event.target.value)}
                className="h-12 bg-card px-5 md:text-base"
              />
              <Button
                type="submit"
                size="xl"
                disabled={!canSend}
                // Keeps keyboard focus on Send while it waits
                focusableWhenDisabled
                // Keeps the input focused, so a phone's keyboard stays open
                onMouseDown={(event) => event.preventDefault()}
              >
                Send
              </Button>
            </div>
          </form>
        </main>
        <AdSlot className="mx-0 w-[192px] shrink-0 p-4 max-lg:hidden xl:w-[332px]" />
      </div>
    </div>
  )
}

/** Keeps older messages in place while new ones arrive, in browsers that do not do it themselves (Safari). */
function useScrollAnchor(scrollerRef: RefObject<HTMLDivElement | null>, messages: unknown) {
  const heightRef = useRef(0)

  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller || CSS.supports('overflow-anchor', 'auto')) return
    // scrollTop is 0 at the newest message and negative above it
    if (scroller.scrollTop < 0) scroller.scrollTop -= scroller.scrollHeight - heightRef.current
    heightRef.current = scroller.scrollHeight
  }, [scrollerRef, messages])
}

function RoomClosed() {
  return (
    <RedPage>
      <h1 className="font-heading text-4xl font-bold tracking-tight text-balance md:text-5xl">
        This room is closed
      </h1>
      <p className="max-w-xl text-lg text-balance">
        Rooms close when everyone has left, after five minutes without a message, or one hour after
        they start. If this one should be open, check its name.
      </p>
      <RoomStarter />
    </RedPage>
  )
}

const pinErrors = {
  missing: undefined,
  wrong: 'That PIN is not right.',
  'too-many': 'Too many wrong PINs. Wait a minute and try again, or ask for a new room.',
}

type PinFormProps = {
  roomId: string
  problem: keyof typeof pinErrors
  checking: boolean
  onSubmit: (pin: string) => void
}

/** The door of a private room, for people from the home page and from a shared link. The fourth digit submits. */
function PinForm({ roomId, problem, checking, onSubmit }: PinFormProps) {
  const [pin, setPin] = useState('')
  const [sentPin, setSentPin] = useState('')
  const error = !checking && !pin && pinErrors[problem]

  function changePin(typedPin: string) {
    if (checking) return
    if (!isPin(typedPin)) return setPin(typedPin)
    setSentPin(typedPin)
    setPin('')
    onSubmit(typedPin)
  }

  return (
    <RedPage>
      <RoomHeading roomId={roomId} />
      <p className="max-w-xl text-lg text-balance">
        This room is private. Ask the person who created it for the PIN.
      </p>
      <PinInput
        value={checking ? sentPin : pin}
        onValueChange={changePin}
        aria-invalid={Boolean(error)}
        aria-describedby="pin-error"
      />
      <p id="pin-error" role="alert" className="font-medium empty:hidden">
        {error}
      </p>
      {checking && <Progress>Checking the PIN…</Progress>}
    </RedPage>
  )
}

function Connecting({ roomId }: { roomId: string }) {
  return (
    <RedPage>
      <RoomHeading roomId={roomId} />
      <Progress>Connecting…</Progress>
    </RedPage>
  )
}

function RoomHeading({ roomId }: { roomId: string }) {
  return (
    <>
      <RoomAvatar roomId={roomId} className="size-24" />
      <h1 className="max-w-full font-heading text-4xl font-bold tracking-tight text-balance wrap-break-word md:text-5xl">
        {roomName(roomId)}
      </h1>
    </>
  )
}

const SLOW_AFTER = 8000

/** Some networks let only a few connections through, so it says what to do when none works. */
function Progress({ children }: { children: ReactNode }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div role="status" className="flex max-w-md flex-col items-center gap-3 text-lg">
      <p className="flex items-center gap-2 font-medium">
        <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:hidden" />
        {children}
      </p>
      {slow && (
        <p className="text-sm text-balance text-primary-foreground/80">
          This is taking longer than usual. We keep trying while this page is open. If it does not
          work, try another network, such as mobile data, or another browser.
        </p>
      )}
    </div>
  )
}
