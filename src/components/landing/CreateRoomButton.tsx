import { useHydrated, useNavigate } from '@tanstack/react-router'
import { type ComponentProps, type FormEvent, useId, useRef, useState } from 'react'
import { PinInput } from '@/components/room/PinInput'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MAX_ROOM_NAME_LENGTH, parseRoomId, roomName } from '@/rooms/protocol'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Takes the creator of a private room in without asking for the PIN they just chose. */
    pin?: string
    createdAt?: number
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

/** Asks for the new room's name and kind, creates it and opens it. */
export function CreateRoomButton(props: ComponentProps<typeof Button>) {
  const navigate = useNavigate()
  // A press does nothing until the JavaScript has loaded, so the button looks disabled until then
  const hydrated = useHydrated()
  const id = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState('public')
  const [creating, setCreating] = useState(false)
  const [nameError, setNameError] = useState('')
  const [failed, setFailed] = useState(false)

  function refuseName(error: string) {
    setNameError(error)
    nameRef.current!.focus()
  }

  async function createRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (creating) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name')).trim() || undefined
    const pin = form.get('pin')?.toString()
    setFailed(false)
    if (name && !parseRoomId(name)) return refuseName('Use letters or numbers in the name.')

    setCreating(true)
    try {
      const response = await fetch('/api/rooms', {
        method: 'POST',
        body: JSON.stringify({ name, pin }),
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
        state: { pin, createdAt: Date.now() },
      })
    } catch (error) {
      console.error(error)
      setFailed(true)
    } finally {
      setCreating(false)
    }
  }

  return (
    <>
      <Button {...props} disabled={!hydrated} onClick={() => dialogRef.current!.showModal()} />
      <dialog
        ref={dialogRef}
        aria-labelledby={`${id}-title`}
        {...{ closedby: 'any' }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-[2rem] bg-card p-6 text-left text-card-foreground shadow-xl backdrop:bg-black/50"
      >
        <form onSubmit={createRoom} className="flex flex-col gap-5">
          <h2 id={`${id}-title`} className="font-heading text-2xl font-bold tracking-tight">
            New room
          </h2>
          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-name`} className="text-sm font-medium">
              Name <span className="font-normal text-muted-foreground">(optional)</span>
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
              className="h-12 px-5 md:text-base"
            />
            <p
              id={`${id}-name-error`}
              role="alert"
              className="text-sm wrap-break-word text-destructive empty:hidden"
            >
              {nameError}
            </p>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Who can join?</legend>
            {kinds.map(({ value, label, detail }) => (
              <label
                key={value}
                className="flex cursor-pointer items-start gap-3 rounded-3xl border p-4 has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-3 has-focus-visible:ring-ring"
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
          {kind === 'private' && (
            <div className="flex flex-col gap-2">
              <label htmlFor={`${id}-pin`} className="text-sm font-medium">
                Choose a 4-digit PIN
              </label>
              <PinInput id={`${id}-pin`} placeholder="1234" />
            </div>
          )}
          <p role="alert" className="text-sm text-destructive empty:hidden">
            {failed &&
              'The room could not be created. Check your connection, wait a minute and try again.'}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="xl"
              onClick={() => dialogRef.current!.close()}
            >
              Cancel
            </Button>
            <Button type="submit" size="xl" disabled={creating} focusableWhenDisabled>
              {creating ? 'Creating…' : 'Create'}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  )
}
