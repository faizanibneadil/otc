import { Link, useHydrated } from '@tanstack/react-router'
import { Users } from 'lucide-react'
import {
  type FormEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react'
import { AdSlot } from '@/components/AdSlot'
import { Header } from '@/components/Header'
import { InstallBubble } from '@/components/landing/InstallBubble'
import { RoomStarter } from '@/components/landing/RoomStarter'
import { useCreateRoom } from '@/components/landing/useCreateRoom'
import { Countdown } from '@/components/room/Countdown'
import { CopyLinkButton } from '@/components/room/CopyLinkButton'
import { MessageList } from '@/components/room/MessageList'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { MAX_MESSAGE_LENGTH } from '@/rooms/protocol'
import { useChatRoom } from '@/rooms/useChatRoom'

export function Room({ roomId }: { roomId: string }) {
  const room = useChatRoom(roomId)
  const { status, senderId, name, peopleCount, closesAt, draft, waitSeconds } = room
  const scrollerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const hydrated = useHydrated()
  // Not autoFocus: that would focus the input while it is still read-only
  useEffect(() => {
    if (hydrated) inputRef.current?.focus()
  }, [hydrated])
  useScrollAnchor(scrollerRef, room.messages)

  if (status === 'ended') return <RoomClosed />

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
  if (status === 'connecting') notice = senderId ? 'Connection lost. Reconnecting…' : 'Connecting…'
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
      </>
    )
  }

  return (
    <div className="flex h-dvh flex-col">
      <Header
        compact
        className="border-transparent bg-primary px-4 py-3 text-primary-foreground sm:px-6"
        nav={
          <div className="flex items-center gap-2 text-sm sm:gap-5">
            <h1 className="room-id font-medium">
              <span className="max-sm:sr-only">Room </span>
              <span className="select-all">{roomId}</span>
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
          {/* Gone on a short screen, such as an Android phone with its keyboard open, to leave room for the messages */}
          <InstallBubble className="px-4 pt-3 pb-2 [@media(max-height:30rem)]:hidden" />
          <div
            ref={scrollerRef}
            tabIndex={0}
            aria-label="Messages"
            role="region"
            className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-4 outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset sm:px-6"
          >
            {senderId && <MessageList messages={room.messages} ownId={senderId} />}
          </div>

          <form onSubmit={send} className="px-4 pt-3 pb-4 sm:px-6">
            <p role="status" className="px-5 text-sm not-empty:pb-2">
              {notice}
            </p>
            <div className="flex gap-2">
              <Input
                ref={inputRef}
                aria-label="Message"
                placeholder="Message"
                name="message"
                dir="auto"
                autoComplete="off"
                enterKeyHint="send"
                // Text typed before the JavaScript has loaded would be lost
                readOnly={!hydrated}
                value={draft}
                onChange={(event) => room.setDraft(event.target.value)}
                className="h-12 bg-card px-5 md:text-base"
              />
              <Button
                type="submit"
                size="xl"
                disabled={!canSend}
                // Keeps keyboard focus on Send while it waits. Not before the first connection:
                // until then only a really disabled button stops Enter from reloading the page.
                focusableWhenDisabled={senderId !== undefined}
                // Keeps the input focused, so a phone's keyboard stays open
                onMouseDown={(event) => event.preventDefault()}
              >
                Send
              </Button>
            </div>
            <LegalNote className="pt-2" />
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
    <div className="flex min-h-dvh flex-col bg-primary text-primary-foreground">
      <Header className="border-transparent" />
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-10 text-center sm:px-6">
        <h1 className="font-heading text-4xl font-bold tracking-tight text-balance md:text-5xl">
          This room is closed
        </h1>
        <p className="max-w-xl text-lg text-balance">
          Rooms close after five minutes without a message, or one hour after they start. If this
          one should be open, check its ID.
        </p>
        <RoomStarter {...useCreateRoom()} />
        <LegalNote />
      </main>
    </div>
  )
}

/** For people who arrive by a room link and never see the home page footer. */
function LegalNote({ className }: { className?: string }) {
  // New tabs, so that reading them does not leave the room
  return (
    <p className={cn('text-center text-xs text-balance', className)}>
      By using a room, you agree to our{' '}
      <Link to="/terms" target="_blank" className="underline underline-offset-2">
        Terms
      </Link>
      . See our{' '}
      <Link to="/privacy" target="_blank" className="underline underline-offset-2">
        Privacy Policy
      </Link>
      .
    </p>
  )
}
