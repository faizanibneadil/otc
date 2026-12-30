/** The internet connection a request comes from. Undefined only in tests, Cloudflare always knows it. */
export function networkOf(request: Request) {
  const ip = request.headers.get('CF-Connecting-IP')
  if (!ip) return undefined
  // One IPv6 user owns a whole /64 range, so count the range instead of the single address
  return ip.includes(':') ? ipv6Range(ip) : ip
}

export async function isWithinLimit(limit: RateLimit, network: string | undefined) {
  if (!network) return true
  const { success } = await limit.limit({ key: network })
  return success
}

/** The first 4 of the 8 groups. `::` stands for the groups of zeros that were left out. */
function ipv6Range(ip: string) {
  const [start, end = []] = ip.split('::').map((part) => part.split(':'))
  const zeros = Array<string>(8 - start.length - end.length).fill('0')
  return [...start, ...zeros, ...end].slice(0, 4).join(':')
}
