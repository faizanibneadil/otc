import { cn } from '@/lib/utils'

type PinInputProps = Omit<React.ComponentProps<'input'>, 'value' | 'onChange'> & {
  value: string
  onValueChange: (pin: string) => void
}

/** Four boxes, one per digit. One invisible input lies over them, so pasting and screen readers work. */
export function PinInput({ value, onValueChange, ...props }: PinInputProps) {
  return (
    <div className="group relative flex justify-center gap-3">
      <input
        name="pin"
        aria-label="PIN, 4 digits"
        required
        pattern="[0-9]{4}"
        title="4 digits"
        maxLength={4}
        inputMode="numeric"
        autoComplete="off"
        autoFocus
        value={value}
        onChange={(event) => onValueChange(event.target.value.replace(/[^0-9]/g, ''))}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
        {...props}
      />
      {[0, 1, 2, 3].map((index) => (
        <span
          key={index}
          aria-hidden="true"
          className={cn(
            'grid h-16 w-14 place-items-center rounded-2xl border border-transparent bg-input/50 text-2xl font-semibold group-has-aria-invalid:border-destructive',
            index === Math.min(value.length, 3) &&
              'group-focus-within:border-ring group-focus-within:ring-3 group-focus-within:ring-ring',
          )}
        >
          {value[index]}
        </span>
      ))}
    </div>
  )
}
