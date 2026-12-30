import { Users } from 'lucide-react'
import { type FormEvent, useRef } from 'react'
import { AdSlot } from '@/components/AdSlot'
import { Header } from '@/components/Header'
import { RoomStarter } from '@/components/landing/RoomStarter'
import { Countdown } from '@/components/room/Countdown'
import { CopyLinkButton } from '@/components/room/CopyLinkButton'
import { MessageList } from '@/components/room/MessageList'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MAX_MESSAGE_LENGTH } from '@/rooms/protocol'
import { useChatRoom } from '@/rooms/useChatRoom'

export function Room({ roomId }: { roomId: string }) {
  const room = useChatRoom(roomId)
  const { status, senderId, peopleCount, closesAt, draft, waitSeconds } = room
  const scrollerRef = useRef<HTMLDivElement>(null)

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

  let notice = ''
  if (status === 'connecting') notice = senderId ? 'Connection lost. Reconnecting…' : 'Connecting…'
  else if (waitSeconds) notice = `You're sending too fast. Try again in ${waitSeconds} sec.`
  else if (tooLong) notice = `Messages can have up to ${MAX_MESSAGE_LENGTH} characters.`

  return (
    <div className="flex h-dvh flex-col">
      <Header
        className="px-4 py-3 sm:px-6"
        nav={
          <div className="flex items-center gap-3 text-sm sm:gap-5">
            <h1 className="room-id font-medium">
              <span className="max-sm:sr-only">Room </span>
              <span className="select-all">{roomId}</span>
            </h1>
            {peopleCount !== undefined && (
              <span className="flex items-center gap-1.5 text-muted-foreground tabular-nums">
                <Users aria-hidden="true" className="size-4" />
                {peopleCount}{' '}
                <span className="max-sm:sr-only">{peopleCount === 1 ? 'person' : 'people'}</span>
              </span>
            )}
            {closesAt !== undefined && <Countdown closesAt={closesAt} onClose={room.end} />}
            <CopyLinkButton />
          </div>
        }
      />

      {/* Ads: beside the chat on wide screens, above it on smaller ones. Never AdSense, which bans chat pages. */}
      <AdSlot className="min-h-[50px] shrink-0 border-b p-2 md:min-h-[50px] lg:hidden" />
      <div className="flex min-h-0 flex-1 justify-center">
        <AdSlot className="mx-0 w-[192px] shrink-0 p-4 max-lg:hidden xl:w-[332px]" />
        <main className="flex min-w-0 max-w-3xl flex-1 flex-col">
          <div
            ref={scrollerRef}
            tabIndex={0}
            aria-label="Messages"
            role="region"
            className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-4 outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset sm:px-6"
          >
            {senderId && <MessageList messages={room.messages} ownId={senderId} />}
          </div>

          <form onSubmit={send} className="px-4 pt-2 pb-4 sm:px-6">
            <p role="status" className="px-5 text-sm text-muted-foreground not-empty:pb-2">
              {notice}
            </p>
            <div className="flex gap-2">
              <Input
                aria-label="Message"
                placeholder="Message"
                name="message"
                dir="auto"
                autoComplete="off"
                enterKeyHint="send"
                maxLength={MAX_MESSAGE_LENGTH}
                value={draft}
                onChange={(event) => room.setDraft(event.target.value)}
                className="h-12 px-5 md:text-base"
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
          </form>
        </main>
        <AdSlot className="mx-0 w-[192px] shrink-0 p-4 max-lg:hidden xl:w-[332px]" />
      </div>
    </div>
  )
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
        <RoomStarter />
      </main>
    </div>
  )
}
