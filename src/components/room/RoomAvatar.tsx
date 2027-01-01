import { cn } from '@/lib/utils'

const EARS = [
  <path key="round" d="M9 15a5 5 0 1 1 7-6M31 15a5 5 0 1 0-7-6" />,
  <path key="pointed" d="M8 19 9 5l9 6M32 19 31 5l-9 6" />,
  <path key="long" d="M12 14C8 2 15-1 17 11M28 14c4-12-3-15-5-3" />,
  <path key="tuft" d="M14 11l1-6 4 4 3-6 2 6 4-2-1 5" />,
]

const EYES = [
  <path key="dots" strokeWidth="4" d="M15 21v.01M25 21v.01" />,
  <path key="happy" d="M12.5 21.5q2.5-4 5 0M22.5 21.5q2.5-4 5 0" />,
  <path key="wink" d="M15 20v2M22.5 21h5" />,
  <g key="wide">
    <path stroke="#fff" strokeWidth="7" d="M15 21v.01M25 21v.01" />
    <path strokeWidth="3" d="M15.5 21v.01M25.5 21v.01" />
  </g>,
]

const MOUTHS = [
  <path key="smile" d="M16 27q4 4 8 0" />,
  <path key="open" fill="currentColor" d="M16.5 27h7q-.5 4.5-3.5 4.5t-3.5-4.5z" />,
  <path key="cat" d="M15 27q2.5 3 5 0 2.5 3 5 0" />,
  <path key="small" d="M18.5 28.5h3" />,
]

/** A small creature drawn from the room's name, so everyone sees the same one and nothing is stored. */
export function RoomAvatar({ roomId, className }: { roomId: string; className?: string }) {
  let seed = 0
  for (const character of roomId) seed = Math.imul(seed ^ character.codePointAt(0)!, 0x01000193) + 1
  const pick = (count: number) => {
    seed = Math.imul(seed ^ (seed >>> 15), 0x85ebca77)
    return ((seed ^ (seed >>> 13)) >>> 0) % count
  }
  const hue = pick(24) * 15
  const body = `hsl(${(hue + 90 + pick(7) * 30) % 360} 75% 68%)`

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('rounded-full text-[#1c1917]', className)}
      style={{ background: `hsl(${hue} 85% 86%)` }}
    >
      <g fill={body} stroke={body}>
        {EARS[pick(EARS.length)]}
        <path d="M20 10c9 0 13 6 13 14s-4 17-13 17S7 32 7 24s4-14 13-14z" />
      </g>
      {EYES[pick(EYES.length)]}
      {MOUTHS[pick(MOUTHS.length)]}
    </svg>
  )
}
