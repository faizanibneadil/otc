import { cn } from '@/lib/utils'
import { PIN_LENGTH } from '@/rooms/protocol'

type PinInputProps = Omit<React.ComponentProps<'input'>, 'value' | 'onChange'> & {
  value: string
  onValueChange: (pin: string) => void
}

/** One box per digit. One invisible input lies over them, so pasting and screen readers work. */
export function PinInput({ value, onValueChange, ...props }: PinInputProps) {
  return (
    <div className="group relative flex w-full max-w-96 justify-center gap-2 self-center">
      <input
        name="pin"
        aria-label={`PIN, ${PIN_LENGTH} digits`}
        required
        pattern={`[0-9]{${PIN_LENGTH}}`}
        title={`${PIN_LENGTH} digits`}
        maxLength={PIN_LENGTH}
        inputMode="numeric"
        autoComplete="off"
        autoFocus
        value={value}
        onChange={(event) => onValueChange(event.target.value.replace(/[^0-9]/g, ''))}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
        {...props}
      />
      {Array.from({ length: PIN_LENGTH }, (_, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={cn(
            'grid h-16 flex-1 place-items-center rounded-2xl bg-card text-2xl font-semibold text-card-foreground',
            index === Math.min(value.length, PIN_LENGTH - 1) &&
              'group-focus-within:ring-3 group-focus-within:ring-foreground',
          )}
        >
          {value[index]}
        </span>
      ))}
    </div>
  )
}
