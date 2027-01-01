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

const CLOSE_CODE_HEADER = 'X-Close-Code'

/**
 * The answer of a Durable Object to someone who may not connect. `answerSocket` must turn it into a
 * closed socket: one that the object itself closed would still bring it every message of a script.
 */
export function refusal(code: number, reason?: string) {
  return new Response(reason, { status: 403, headers: { [CLOSE_CODE_HEADER]: `${code}` } })
}

/** Accepts a refused socket only to close it, because browsers hide the status of a refused one. */
export async function answerSocket(response: Response) {
  const code = response.headers.get(CLOSE_CODE_HEADER)
  if (!code) return response

  const { 0: client, 1: server } = new WebSocketPair()
  server.accept()
  server.close(Number(code), await response.text())
  return new Response(null, { status: 101, webSocket: client })
}

/**
 * Messages that may still arrive on sockets that were closed already. Closing only asks the other side
 * to stop, and a script can ignore that and keep sending, which costs the daily quota. Restarting the
 * object is the only way to cut it off. Everyone else is cut off too, but their browser reconnects.
 */
export const LATE_MESSAGE_LIMIT = 1000

/** The first 4 of the 8 groups. `::` stands for the groups of zeros that were left out. */
function ipv6Range(ip: string) {
  const [start, end = []] = ip.split('::').map((part) => part.split(':'))
  const zeros = Array<string>(8 - start.length - end.length).fill('0')
  return [...start, ...zeros, ...end].slice(0, 4).join(':')
}
