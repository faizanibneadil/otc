import { memo } from 'react'
import { cn } from '@/lib/utils'
import type { ChatMessage } from '@/rooms/protocol'

type MessageListProps = { messages: ChatMessage[]; ownId: string }

export const MessageList = memo(function MessageList({ messages, ownId }: MessageListProps) {
  return (
    // mb-auto keeps a short chat at the top of the bottom-anchored scroller
    <div role="log" className="mb-auto flex flex-col gap-1.5 py-6">
      {messages.length === 0 && (
        <p className="self-center rounded-3xl bg-card px-4 py-2.5 text-center">
          No messages yet. Copy the room link and send it to the people you want here.
        </p>
      )}
      {messages.map(({ id, senderId, text }, index) => {
        const mine = senderId === ownId
        const startsRun = senderId !== messages[index - 1]?.senderId
        return (
          <div
            key={id}
            className={cn(
              'flex max-w-[80%] flex-col gap-1',
              mine ? 'items-end self-end' : 'items-start self-start',
              startsRun && 'not-first:mt-3',
            )}
          >
            {startsRun && (
              <span className={cn('px-4 text-xs font-medium', mine && 'sr-only')}>
                {mine ? 'You' : `Guest ${senderId.slice(0, 4).toUpperCase()}`}
              </span>
            )}
            <p
              dir="auto"
              className={cn(
                'max-w-full rounded-3xl px-4 py-2.5 wrap-anywhere whitespace-pre-wrap',
                mine ? 'bg-primary text-primary-foreground' : 'bg-card',
              )}
            >
              {text}
            </p>
          </div>
        )
      })}
    </div>
  )
})
