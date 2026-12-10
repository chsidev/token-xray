import { formatUsd, plural } from '@xray/shared'

import type { ApiErrorKind } from '@/api/errors'
import type { HoldingsErrorKind } from '@/features/wallet/holdings'
import type { HoldingRow, WalletView } from '@/features/wallet/rank'
import type { IconName } from '@/theme/components/Icon'

/** Whose wallet is on screen: the signed-in person's own, or an address they entered ("these tokens"). */
export type Perspective = 'own' | 'viewed'

/**
 * The hero over the checked top tokens. `count` and `words` split a "2 of your tokens have red flags" headline
 * so the count can lead in big type; both are null otherwise.
 *
 * Tone: `red` when a token has red flags; `neutral` for "no red flags", which is not a green "OK": a snapshot
 * only counts red flags; `unknown` when the tokens couldn't be checked.
 */
export type Summary = {
  body: string
  count: number | null
  headline: string
  retry: boolean
  tone: 'red' | 'neutral' | 'unknown'
  words: string | null
}

const RETRY_OR_TAP = 'Try again, or tap a token to check it on its own.'

/** What to do about a Worker failure. */
function failureHint(error: ApiErrorKind | null): string {
  switch (error) {
    case 'rate_limited':
      return 'Too many checks are running right now. Try again in a minute.'
    case 'offline':
      return 'Check your Wi-Fi or mobile data, then try again.'
    default:
      return RETRY_OR_TAP
  }
}

/** "We checked your 10 most valuable tokens." with what didn't come back, if anything. */
function checkedSentence({ checked, failed, top }: WalletView['counts'], own: boolean): string {
  if (failed > 0) {
    const scope = own
      ? `We checked ${checked} of your ${top} most valuable tokens.`
      : `We checked ${checked} of the ${top} most valuable tokens in this wallet.`
    return `${scope} We couldn't check the other ${failed === 1 ? 'one' : failed}.`
  }
  if (top === 1) {
    return own ? 'We checked your most valuable token.' : 'We checked the most valuable token in this wallet.'
  }
  return own
    ? `We checked your ${top} most valuable tokens.`
    : `We checked the ${top} most valuable tokens in this wallet.`
}

/**
 * The words after the count of flagged tokens: "of your tokens has a red flag", "of these tokens have red flags".
 * They take any number, so the hero agrees with its count on every frame while it climbs.
 */
export function flaggedWords(count: number, perspective: Perspective): string {
  const whose = perspective === 'own' ? 'of your tokens' : 'of these tokens'
  return count === 1 ? `${whose} has a red flag` : `${whose} have red flags`
}

const unknown = (headline: string, body: string, retry: boolean): Summary => ({
  body,
  count: null,
  headline,
  retry,
  tone: 'unknown',
  words: null,
})

export function summaryFor(view: Pick<WalletView, 'counts' | 'error' | 'outcome'>, perspective: Perspective): Summary {
  const own = perspective === 'own'
  const { counts } = view

  switch (view.outcome) {
    case 'prices_failed':
      return unknown(
        own ? "We couldn't rank your tokens right now" : "We couldn't rank this wallet's tokens right now",
        `Prices didn't load, so nothing was checked automatically. ${failureHint(view.error)}`,
        true,
      )
    case 'snapshots_failed':
      return unknown(
        own ? "We couldn't check your top tokens right now" : "We couldn't check this wallet's top tokens right now",
        `The checks didn't come back. ${failureHint(view.error)}`,
        true,
      )
    case 'none_priced':
      return unknown(
        own ? 'None of your tokens has a market price' : 'None of these tokens has a market price',
        'So nothing was checked automatically. Tap a token to check it.',
        false,
      )
    case 'checked':
      break
  }

  if (counts.checked === 0) {
    return unknown(
      own ? "We couldn't check your top tokens" : "We couldn't check this wallet's top tokens",
      RETRY_OR_TAP,
      true,
    )
  }

  const scope = checkedSentence(counts, own)
  if (counts.flagged > 0) {
    const words = flaggedWords(counts.flagged, perspective)
    return {
      body: counts.failed > 0 ? scope : `${scope} Riskiest first.`,
      count: counts.flagged,
      headline: `${counts.flagged} ${words}`,
      retry: false,
      tone: 'red',
      words,
    }
  }

  return {
    body: counts.failed > 0 ? scope : `${scope} Open one for its full X-ray.`,
    count: null,
    headline:
      counts.failed > 0
        ? 'No red flags in the tokens we could check'
        : own
          ? 'No red flags in your top tokens'
          : "No red flags in this wallet's top tokens",
    retry: false,
    tone: 'neutral',
    words: null,
  }
}

/** "We priced 200 of your 340 tokens." when the wallet holds more than the price cap; null otherwise. */
export function pricedNote(view: Pick<WalletView, 'outcome' | 'priced'>, perspective: Perspective): string | null {
  const { count, total } = view.priced
  if (view.outcome === 'prices_failed' || total <= count) {
    return null
  }
  const scope =
    perspective === 'own'
      ? `We priced ${count} of your ${total} tokens.`
      : `We priced ${count} of the ${total} tokens in this wallet.`
  return `${scope} The rest are listed last.`
}

export type HoldingsErrorCopy = { body: string; icon: IconName; retry: boolean; title: string }

/**
 * When the wallet itself couldn't be read from the Solana RPC. Only `invalid` depends on whose wallet it is: an
 * entered address may be mistyped, but the signed-in wallet's own address came from the wallet app.
 */
export function holdingsErrorCopy(kind: HoldingsErrorKind, perspective: Perspective): HoldingsErrorCopy {
  switch (kind) {
    case 'rate_limited':
      return {
        body: 'Try again in a minute.',
        icon: 'clock',
        retry: true,
        title: 'The Solana network is busy right now.',
      }
    case 'offline':
      return {
        body: 'Check your Wi-Fi or mobile data, then try again.',
        icon: 'offline',
        retry: true,
        title: "We couldn't reach the Solana network.",
      }
    case 'invalid':
      if (perspective === 'own') {
        return {
          body: "The Solana network didn't accept the request for your wallet. Try again in a moment.",
          icon: 'server',
          retry: true,
          title: "We couldn't read your wallet.",
        }
      }
      return {
        body: "The Solana network doesn't accept it as a wallet address. Check that you copied all of it.",
        icon: 'question',
        retry: false,
        title: "We couldn't read this address.",
      }
    case 'failed':
      return {
        body: "The Solana network sent an answer we couldn't use. Try again in a moment.",
        icon: 'server',
        retry: true,
        title: "We couldn't read this wallet.",
      }
  }
}

/**
 * Under "Check any wallet address". Entered wallet addresses are never stored, but a token checked from the wallet
 * screen lands in Recents like any other check, so the copy only promises the first.
 */
export const CHECK_ANY_BODY =
  "See the red flags in any Solana wallet's tokens. Wallet addresses you enter aren't saved."

/** Under "Viewing 8fQx…3kLp". */
export const VIEWING_NOTE = "Read from the public blockchain. This address isn't saved."

export function emptyCopy(perspective: Perspective): { body: string; title: string } {
  return perspective === 'own'
    ? {
        body: 'We list tokens with a balance. SOL and NFTs are left out. To see a check at work, try any wallet address below.',
        title: 'No tokens in this wallet yet',
      }
    : {
        body: "This address holds no tokens with a balance. SOL and NFTs are left out. If it's a token's own address, check it as a token.",
        title: 'No tokens in this wallet',
      }
}

/** While the wallet is read, then (once `found` is known) while its tokens are priced and checked. */
export function loadingCopy(perspective: Perspective, found?: number): string {
  if (found === undefined) {
    return perspective === 'own' ? 'Reading your wallet…' : 'Reading this wallet…'
  }
  return found === 1 ? 'Found 1 token. Checking it…' : `Found ${plural(found, 'token')}. Checking the most valuable…`
}

export const INVALID_WALLET_ADDRESS = "That isn't a Solana wallet address. They're 32 to 44 letters and numbers."

/** A row's value: "$1,234", or why there is none. */
export function valueLabel(row: Pick<HoldingRow, 'asked' | 'value'>): string {
  if (row.value !== null) {
    return formatUsd(row.value)
  }
  return row.asked ? 'No price' : 'Not priced'
}

/**
 * A row's value and amount, as a screen reader says them: "Worth $1,234, 1.5M held", or "No price, 100T held".
 * A token without a price (the Worker gives none to dust with under $1,000 in its pools) is never "worth" anything.
 */
export function holdingPhrase(row: Pick<HoldingRow, 'asked' | 'uiAmount' | 'value'>): string {
  const value = valueLabel(row)
  return `${row.value === null ? value : `Worth ${value}`}, ${formatAmount(row.uiAmount)} held`
}

function trimZeros(text: string): string {
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text
}

const UNITS: [number, string][] = [
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M'],
]

/** A token amount, short: 12.5, 1,235, 1.5M, 0.00123. */
export function formatAmount(n: number): string {
  if (n < 0.000001) {
    return '<0.000001'
  }
  if (n < 1) {
    return trimZeros(n.toPrecision(3))
  }
  if (n < 1000) {
    return trimZeros(n.toFixed(2))
  }
  if (n < 1e6) {
    return Math.round(n).toLocaleString('en-US')
  }
  const [unit, suffix] = UNITS.find(([size]) => n >= size) ?? [1e6, 'M']
  const scaled = n / unit
  return `${scaled >= 1000 ? Math.round(scaled).toLocaleString('en-US') : trimZeros(scaled.toFixed(2))}${suffix}`
}
