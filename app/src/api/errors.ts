/**
 * What went wrong, in the terms the screens need. Each kind has its own screen and copy:
 *  - invalid:      the Worker refused the address or request (400)
 *  - not_found:    no token or pool with that address on Solana (404)
 *  - rate_limited: too many checks; wait `retryAfterSec` (429)
 *  - upstream:     the Worker or CoinGecko failed, or answered with something unreadable (500, 502, anything else)
 *  - offline:      no answer at all: no network, or no reply within the timeout
 */
export type ApiErrorKind = 'invalid' | 'not_found' | 'rate_limited' | 'upstream' | 'offline'

export class ApiClientError extends Error {
  readonly kind: ApiErrorKind
  /** Seconds to wait before retrying; only for `rate_limited`, when the Worker sent `Retry-After`. */
  readonly retryAfterSec?: number
  /** The HTTP status, when there was a response. */
  readonly status?: number

  constructor(kind: ApiErrorKind, init: { cause?: unknown; retryAfterSec?: number; status?: number } = {}) {
    super(init.status ? `${kind} (HTTP ${init.status})` : kind, { cause: init.cause })
    this.name = 'ApiClientError'
    this.kind = kind
    this.retryAfterSec = init.retryAfterSec
    this.status = init.status
  }
}

/** Upstream and network failures are worth one more try; the others will answer the same way again. */
export function isRetryable(error: unknown): boolean {
  return error instanceof ApiClientError && (error.kind === 'upstream' || error.kind === 'offline')
}

/** Maps a non-2xx status to the kind of failure. */
export function kindForStatus(status: number): ApiErrorKind {
  switch (status) {
    case 400:
      return 'invalid'
    case 404:
      return 'not_found'
    case 429:
      return 'rate_limited'
    default:
      return 'upstream'
  }
}

/** `Retry-After` as whole seconds: either a number of seconds or an HTTP date. Unusable values give undefined. */
export function parseRetryAfter(header: string | null, now: number = Date.now()): number | undefined {
  const value = header?.trim()
  if (!value) {
    return undefined
  }
  if (/^\d+$/.test(value)) {
    return Number(value)
  }
  // An HTTP date always ends in GMT ("Wed, 09 Dec 2026 12:00:45 GMT"); anything else is noise.
  const at = /GMT$/i.test(value) ? Date.parse(value) : Number.NaN
  return Number.isNaN(at) ? undefined : Math.max(0, Math.ceil((at - now) / 1000))
}
