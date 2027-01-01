import { createFileRoute, Link, useHydrated, useNavigate } from '@tanstack/react-router'
import { type FormEvent, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { RedPage } from '@/components/RedPage'
import { PinInput } from '@/components/room/PinInput'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MAX_ROOM_NAME_LENGTH, parseRoomId, PIN_LENGTH, roomName } from '@/rooms/protocol'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Takes the creator of a private room in without asking for the PIN they just chose. */
    pin?: string
  }
}

const kinds = [
  { value: 'public', label: 'Public', detail: 'Anyone can join from the home page.' },
  {
    value: 'private',
    label: 'Private',
    detail: 'Everyone sees it, only people with the PIN join.',
  },
]

export const Route = createFileRoute('/create')({
  head: () => ({
    meta: [
      { title: 'New Room | OTC' },
      // Only a form, so search results should lead to the home page instead
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: CreateRoomPage,
})

/** The button is at the bottom of a small phone's screen, and its error above it can be cut off. */
const scrollTo = (element: HTMLElement | null) => element?.scrollIntoView({ block: 'nearest' })

/** Asks for the new room's name and kind, creates it and opens it. */
function CreateRoomPage() {
  const navigate = useNavigate()
  // A press does nothing until the JavaScript has loaded, so Create looks disabled until then
  const hydrated = useHydrated()
  const id = useId()
  const nameRef = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState('public')
  /** A private room's PIN has a screen of its own, after the name and kind. */
  const [choosingPin, setChoosingPin] = useState(false)
  const [pin, setPin] = useState('')
  const [creating, setCreating] = useState(false)
  const [nameError, setNameError] = useState('')
  const [failed, setFailed] = useState(false)

  function refuseName(error: string) {
    // The name has to be back on the screen before it can take the focus
    flushSync(() => {
      setChoosingPin(false)
      setNameError(error)
    })
    nameRef.current!.focus()
  }

  async function createRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (creating) return
    const name = nameRef.current!.value.trim() || undefined
    const isPrivate = kind === 'private'
    setFailed(false)
    if (name && !parseRoomId(name)) return refuseName('Use letters or numbers in the name.')
    if (isPrivate && !choosingPin) return setChoosingPin(true)

    setCreating(true)
    try {
      const response = await fetch('/api/rooms', {
        method: 'POST',
        body: JSON.stringify({ name, pin: isPrivate ? pin : undefined }),
      })
      if (response.status === 409) {
        return refuseName(
          `A room called “${roomName(parseRoomId(name!)!)}” is already open. Choose another name.`,
        )
      }
      if (!response.ok) throw new Error(`Creating a room failed: ${response.status}`)
      const { roomId } = (await response.json()) as { roomId: string }
      await navigate({
        to: '/room/$roomId',
        params: { roomId },
        // Back from the room leads home, not to this form
        replace: true,
        state: { pin: isPrivate ? pin : undefined },
      })
    } catch (error) {
      console.error(error)
      setFailed(true)
    } finally {
      setCreating(false)
    }
  }

  return (
    <RedPage>
      <h1 className="font-heading text-4xl font-bold tracking-tight text-balance md:text-5xl">
        {choosingPin ? 'Choose a PIN' : 'New room'}
      </h1>
      <form onSubmit={createRoom} className="flex w-full max-w-md flex-col gap-5 text-left">
        <div hidden={choosingPin} className="flex flex-col gap-2 [&[hidden]]:hidden">
          <label htmlFor={`${id}-name`} className="text-sm font-medium">
            Name <span className="font-normal">(optional)</span>
          </label>
          <Input
            ref={nameRef}
            id={`${id}-name`}
            name="name"
            placeholder="Leave empty for a random name"
            autoComplete="off"
            dir="auto"
            maxLength={MAX_ROOM_NAME_LENGTH}
            aria-invalid={Boolean(nameError)}
            aria-describedby={`${id}-name-error`}
            onChange={() => setNameError('')}
            className="h-12 bg-card px-5 text-card-foreground focus-visible:ring-foreground md:text-base"
          />
          <p
            id={`${id}-name-error`}
            role="alert"
            className="text-sm font-medium wrap-break-word empty:hidden"
          >
            {nameError}
          </p>
        </div>
        <fieldset hidden={choosingPin} className="flex flex-col gap-2 [&[hidden]]:hidden">
          <legend className="mb-2 text-sm font-medium">Who can join?</legend>
          {kinds.map(({ value, label, detail }) => (
            <label
              key={value}
              className="flex cursor-pointer items-start gap-3 rounded-3xl bg-card p-4 text-card-foreground has-focus-visible:ring-3 has-focus-visible:ring-foreground"
            >
              <input
                type="radio"
                name="kind"
                value={value}
                checked={kind === value}
                onChange={() => setKind(value)}
                className="mt-0.5 size-5 shrink-0 accent-primary outline-none"
              />
              <span>
                <span className="block font-medium">{label}</span>
                <span className="text-sm text-muted-foreground">{detail}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {choosingPin && (
          <>
            <p id={`${id}-pin-help`}>
              Give these {PIN_LENGTH} digits to the people you want in the room. You can see them
              again in the room.
            </p>
            <PinInput value={pin} onValueChange={setPin} aria-describedby={`${id}-pin-help`} />
          </>
        )}
        {failed && (
          <p ref={scrollTo} role="alert" className="text-sm font-medium">
            The room could not be created. Check your connection, wait a minute and try again.
          </p>
        )}
        <div className="flex justify-end gap-2">
          {choosingPin ? (
            <Button
              type="button"
              variant="ghost"
              size="xl"
              className="focus-visible:ring-primary-foreground"
              onClick={() => setChoosingPin(false)}
            >
              Back
            </Button>
          ) : (
            <Link
              to="/"
              className={buttonVariants({
                variant: 'ghost',
                size: 'xl',
                className: 'focus-visible:ring-primary-foreground',
              })}
            >
              Cancel
            </Link>
          )}
          <Button
            type="submit"
            variant="outline"
            size="xl"
            className="text-foreground focus-visible:ring-foreground"
            disabled={!hydrated || creating}
            focusableWhenDisabled
          >
            {creating ? 'Creating…' : kind === 'private' && !choosingPin ? 'Next' : 'Create'}
          </Button>
        </div>
      </form>
    </RedPage>
  )
}
