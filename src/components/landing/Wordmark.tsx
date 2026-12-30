/** "OTC" at poster size. The tail turns the O into the speech bubble of the favicon. */
export function Wordmark() {
  return (
    <p className="relative mb-3 font-heading text-[clamp(min(10rem,50vw),27vw,21rem)] leading-[0.8] font-extrabold">
      OTC
      <svg
        aria-hidden="true"
        viewBox="0 0 9 8"
        className="absolute top-[78%] left-[0.105em] w-[0.24em] fill-current"
      >
        <path d="M0 0v8l9-7z" />
      </svg>
    </p>
  )
}
