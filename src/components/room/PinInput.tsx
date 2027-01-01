import { Input } from '@/components/ui/input'

/** Four digits, in a form under the name `pin`. */
export function PinInput(props: React.ComponentProps<'input'>) {
  return (
    <Input
      name="pin"
      required
      pattern="[0-9]{4}"
      title="4 digits"
      maxLength={4}
      inputMode="numeric"
      autoComplete="off"
      className="h-12 px-5 tracking-widest placeholder:tracking-normal md:text-base"
      {...props}
    />
  )
}
