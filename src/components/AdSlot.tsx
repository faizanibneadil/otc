/** Room for an ad between sections. Takes no space until an ad is put inside it. */
export function AdSlot({ children }: { children?: React.ReactNode }) {
  return (
    <aside
      aria-label="Advertisement"
      className="mx-auto flex min-h-[250px] w-full max-w-[970px] items-center justify-center px-6 py-10 empty:hidden md:min-h-[90px]"
    >
      {children}
    </aside>
  )
}
