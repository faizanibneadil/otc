import {
  ChevronLeft,
  ChevronUp,
  LoaderCircle,
  Lock,
  Mic,
  SendHorizontal,
  Trash2,
  Users,
} from 'lucide-react'
import {
  type FormEvent,
  type PointerEvent,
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
import { cn, formatTime } from '@/lib/utils'
import {
  isPin,
  MAX_MESSAGE_LENGTH,
  MAX_ROOM_MESSAGES,
  roomName,
  type Voice,
} from '@/rooms/protocol'
import { useChatRoom } from '@/rooms/useChatRoom'
import { useVoiceRecorder } from '@/rooms/useVoiceRecorder'

/** How far to slide from the microphone button, in pixels. */
const CANCEL_DISTANCE = 100
const LOCK_DISTANCE = 70

type RoomProps = { roomId: string; createdPin?: string }

export function Room({ roomId, createdPin }: RoomProps) {
  const room = useChatRoom(roomId, createdPin)
  const { status, senderId, name, peopleCount, closesAt, draft, waitSeconds, unsentVoice } = room
  const scrollerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const sendButtonRef = useRef<HTMLButtonElement>(null)
  const holdStartRef = useRef({ x: 0, y: 0 })
  const recorder = useVoiceRecorder(
    status !== 'ended' && status !== 'full' && status !== 'blocked',
    (voice, sendNow) => {
      if (sendNow) sendVoice(voice)
      else room.setUnsentVoice(voice)
    },
  )
  const { phase } = recorder
  const { muteSoundRef } = room
  useEffect(() => {
    muteSoundRef.current = phase !== 'idle'
  }, [muteSoundRef, phase])
  useScrollAnchor(scrollerRef, room.messages)

  if (status === 'ended') return <RoomClosed />
  if (status === 'full') return <RoomFull />
  if (status === 'blocked') {
    return <NetworkBlocked until={room.blockedUntil!} onTimeUp={room.joinAgain} />
  }
  if (room.pinProblem === 'too-many') {
    return <PinBlocked roomId={roomId} allowedAt={room.pinAllowedAt} onAllowed={room.allowPin} />
  }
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
  const ready = status === 'open' && !waitSeconds
  const canSend =
    phase === 'locked' || (phase === 'idle' && ready && (unsentVoice !== undefined || !tooLong))

  function send(event: FormEvent) {
    event.preventDefault()
    if (!canSend) return
    if (phase === 'locked') return recorder.stop('send')
    if (unsentVoice) return sendVoice(unsentVoice)
    room.send()
    scrollToNewest()
  }

  function sendVoice(voice: Voice) {
    room.sendVoice(voice)
    scrollToNewest()
  }

  function scrollToNewest() {
    // The list is laid out from the bottom, so 0 is the newest message
    scrollerRef.current?.scrollTo({ top: 0 })
  }

  function hold(event: PointerEvent) {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    holdStartRef.current = { x: event.clientX, y: event.clientY }
    void recorder.start('holding')
  }

  function slide(event: PointerEvent) {
    if (phase !== 'holding') return
    if (holdStartRef.current.x - event.clientX > CANCEL_DISTANCE) recorder.stop('discard')
    else if (holdStartRef.current.y - event.clientY > LOCK_DISTANCE) recorder.lock()
  }

  function discardVoice() {
    recorder.stop('discard')
    room.setUnsentVoice(undefined)
  }

  let notice: ReactNode = null
  if (phase === 'holding') notice = 'Release to send, slide up to lock'
  else if (phase === 'locked') notice = 'Recording. Press send when you are done.'
  else if (status === 'connecting') notice = 'Connection lost. Reconnecting…'
  else if (waitSeconds) {
    notice = (
      <>
        You&apos;re sending too fast.{' '}
        {/* Hidden, or a screen reader would read every second out loud */}
        <span aria-hidden="true">Try again in {waitSeconds} sec.</span>
      </>
    )
  } else if (room.sendingVoice) notice = 'Sending voice message…'
  else if (unsentVoice) notice = 'Your voice message is not sent yet.'
  else if (tooLong) notice = `Messages can have up to ${MAX_MESSAGE_LENGTH} characters.`
  else if (recorder.failed && !draft) {
    notice =
      recorder.failed === 'microphone'
        ? 'Cannot use the microphone. Allow it in your browser and try again.'
        : 'The recording did not work. Try again.'
  } else {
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
            {closesAt !== undefined && (
              <span className="tabular-nums">
                <span className="max-sm:sr-only">Closes in </span>
                <Countdown closesAt={closesAt} onTimeUp={room.checkEnded} />
              </span>
            )}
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
              <div className="relative min-w-0 flex-1">
                <Input
                  ref={inputRef}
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
                {/* On top of the input, which keeps its focus: otherwise a phone's keyboard would close
                  and move the microphone away from the finger that holds it */}
                {(phase !== 'idle' || unsentVoice) && (
                  <div className="absolute inset-0 flex items-center gap-3 rounded-3xl bg-card px-5">
                    {phase !== 'holding' && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Delete voice message"
                        className="-ml-2"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={({ detail }) => {
                          discardVoice()
                          // This button goes away, so a keyboard user would lose their place
                          if (detail === 0) inputRef.current?.focus()
                        }}
                      >
                        <Trash2 />
                      </Button>
                    )}
                    {phase === 'idle' ? (
                      <Mic aria-hidden="true" className="size-5 text-primary" />
                    ) : (
                      <span className="size-3 shrink-0 rounded-full bg-primary motion-safe:animate-pulse" />
                    )}
                    <span className="tabular-nums">
                      {formatTime(phase === 'idle' ? unsentVoice!.seconds : recorder.seconds)}
                    </span>
                    {phase === 'holding' && (
                      <span className="ml-auto flex items-center gap-1 text-sm whitespace-nowrap">
                        <ChevronLeft aria-hidden="true" className="size-4" />
                        <span>
                          <span className="max-[22rem]:sr-only">Slide to </span>cancel
                        </span>
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className={cn('relative', (phase === 'locked' || unsentVoice) && 'hidden')}>
                {phase === 'holding' && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-full mb-11 flex flex-col items-center gap-2 rounded-4xl bg-card py-3 shadow-md"
                  >
                    <Lock className="size-4" />
                    <ChevronUp className="size-4 motion-safe:animate-bounce" />
                  </span>
                )}
                <Button
                  variant="outline"
                  size="icon-xl"
                  aria-label="Record voice message"
                  disabled={room.sendingVoice}
                  // Without touch-none, sliding would scroll the page and end the hold
                  className={cn(
                    'touch-none border-transparent bg-card [-webkit-touch-callout:none]',
                    phase === 'holding' &&
                      'z-10 scale-125 bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground',
                  )}
                  onMouseDown={(event) => event.preventDefault()}
                  onContextMenu={(event) => event.preventDefault()}
                  onPointerDown={hold}
                  onPointerMove={slide}
                  onPointerUp={() => recorder.release('send')}
                  // The browser or the phone interrupted, so this was not a decision to send
                  onPointerCancel={() => recorder.release('keep')}
                  // Keyboards and screen readers cannot hold, so for them it starts locked
                  onClick={({ detail }) => {
                    if (detail !== 0) return
                    void recorder.start('locked')
                    sendButtonRef.current?.focus()
                  }}
                >
                  <Mic />
                </Button>
              </div>
              <Button
                ref={sendButtonRef}
                type="submit"
                size="icon-xl"
                aria-label="Send"
                disabled={!canSend}
                // Keeps keyboard focus on Send while it waits
                focusableWhenDisabled
                // Keeps the input focused, so a phone's keyboard stays open
                onMouseDown={(event) => event.preventDefault()}
              >
                <SendHorizontal />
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
        Rooms close when everyone has left, after five minutes without a message, after{' '}
        {MAX_ROOM_MESSAGES} messages, or one hour after they start. If this one should be open,
        check its name.
      </p>
      <RoomStarter />
    </RedPage>
  )
}

function RoomFull() {
  return (
    <RedPage>
      <h1 className="font-heading text-4xl font-bold tracking-tight text-balance md:text-5xl">
        Message limit reached
      </h1>
      <p role="status" className="max-w-xl text-lg text-balance">
        A room can have up to {MAX_ROOM_MESSAGES} messages, and this one is full. It is closed now
        and its messages are deleted. To keep talking, create a new room.
      </p>
      <RoomStarter />
    </RedPage>
  )
}

type PinFormProps = {
  roomId: string
  problem: 'missing' | 'wrong'
  checking: boolean
  onSubmit: (pin: string) => void
}

/** The door of a private room, for people from the home page and from a shared link. The last digit submits. */
function PinForm({ roomId, problem, checking, onSubmit }: PinFormProps) {
  const [pin, setPin] = useState('')
  const [sentPin, setSentPin] = useState('')
  const error = !checking && !pin && problem === 'wrong' && 'That PIN is not right.'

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

type PinBlockedProps = { roomId: string; allowedAt?: number; onAllowed: () => void }

/** After too many wrong PINs, until another one may be tried. */
function PinBlocked({ roomId, allowedAt, onAllowed }: PinBlockedProps) {
  return (
    <RedPage>
      <RoomHeading roomId={roomId} />
      <div role="alert" className="flex max-w-xl flex-col gap-3 text-lg text-balance">
        {allowedAt ? (
          <>
            <p>Too many wrong PINs from this device or network. You can try again in</p>
            <WaitTime until={allowedAt} onTimeUp={onAllowed} />
          </>
        ) : (
          <p>This room got too many wrong PINs, so nobody new can enter. Ask for a new room.</p>
        )}
      </div>
    </RedPage>
  )
}

type WaitTimeProps = { until: number; onTimeUp: () => void }

/** After someone on this internet connection flooded rooms. It can be another person on the same WiFi. */
function NetworkBlocked({ until, onTimeUp }: WaitTimeProps) {
  return (
    <RedPage>
      <h1 className="font-heading text-4xl font-bold tracking-tight text-balance md:text-5xl">
        Your network is blocked for now
      </h1>
      <div role="alert" className="flex max-w-xl flex-col gap-3 text-lg text-balance">
        <p>
          A device on your internet connection sent too many invalid messages. It may not be yours,
          because people on the same WiFi or mobile network can share a connection. You can join
          rooms again in
        </p>
        <WaitTime until={until} onTimeUp={onTimeUp} />
      </div>
    </RedPage>
  )
}

function WaitTime({ until, onTimeUp }: WaitTimeProps) {
  return (
    <>
      {/* Hidden, or a screen reader would read every second out loud */}
      <p aria-hidden="true" className="text-5xl font-semibold tabular-nums">
        <Countdown closesAt={until} onTimeUp={onTimeUp} />
      </p>
      <p className="sr-only">10 minutes or less.</p>
    </>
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
