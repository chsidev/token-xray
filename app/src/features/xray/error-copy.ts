import type { ApiErrorKind } from '@/api/errors'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import type { IconName } from '@/theme/components/Icon'

export type ErrorCopy = { body: string; icon: IconName; title: string }

/** What each failure says: the title is also what a screen reader announces when the scan ends on it. */
export function errorCopy(kind: ApiErrorKind, address: string): ErrorCopy {
  switch (kind) {
    case 'invalid':
      return {
        body: 'Token addresses are 32 to 44 letters and numbers. Check what you pasted or scanned and try again.',
        icon: 'question',
        title: "That isn't a Solana address",
      }
    case 'not_found':
      return {
        body: `There's no trading data for ${ellipsify(address)}. Check that you copied the whole address and that it's a token on Solana.`,
        icon: 'search',
        title: "We couldn't find this token on Solana.",
      }
    case 'rate_limited':
      return {
        body: 'Lots of tokens are being checked, so the data source asked us to slow down for a moment.',
        icon: 'clock',
        title: 'Too many checks right now.',
      }
    case 'upstream':
      // Also a Worker error or an unreadable answer, so it blames no one.
      return {
        body: 'Something went wrong while fetching it. It usually clears up within a minute.',
        icon: 'server',
        title: "We couldn't get this token's data. Try again.",
      }
    case 'offline':
      return {
        body: 'Check your Wi-Fi or mobile data, then try again.',
        icon: 'offline',
        title: "You're offline.",
      }
  }
}
