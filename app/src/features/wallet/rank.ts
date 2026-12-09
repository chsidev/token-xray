import { API_LIMITS, type Snapshot } from '@xray/shared'

import type { ApiErrorKind } from '@/api/errors'
import type { Holding } from '@/features/wallet/holdings'

// A wallet full of airdropped dust must not burn the Worker's CoinGecko budget: price a bounded number of
// mints, then fully check only the most valuable few. The rest are checked when the person taps one.

/** Mints per /v1/prices call. */
export const PRICE_CHUNK: number = API_LIMITS.pricesMax
/** At most this many mints get a price (two calls); the rest are listed unranked. */
export const PRICE_LIMIT = 2 * PRICE_CHUNK
/** The most valuable this-many tokens are checked automatically, in one /v1/snapshots call. */
export const CHECK_LIMIT: number = API_LIMITS.snapshotsMax

// Priced first in wallets past PRICE_LIMIT, so real holdings aren't left unpriced behind airdropped dust.
export const WELL_KNOWN_MINTS: readonly string[] = [
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
  'So11111111111111111111111111111111111111112', // SOL (wrapped)
  'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn', // JitoSOL
  'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So', // mSOL
  'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', // JUP
  'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', // Bonk
  'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', // $WIF
  'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3', // PYTH
  '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R', // RAY
  'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL', // JTO
]
const WELL_KNOWN = new Set(WELL_KNOWN_MINTS)

/** What pricing and checking a wallet's holdings came back with. Failures are kept here, not thrown. */
export type WalletXray = {
  /** The mints asked for a price (at most PRICE_LIMIT), as mintsToPrice ordered them. */
  pricedMints: string[]
  /** Price per mint as the Worker sent it; null or missing means no price. */
  prices: Record<string, number | null>
  /** Why pricing failed; nothing was checked then. */
  pricesError: ApiErrorKind | null
  /** The mints sent for a check: the most valuable, at most CHECK_LIMIT. */
  checkedMints: string[]
  /** The checks that came back. The Worker leaves out a token it can't check. Untrusted until read. */
  snapshots: Snapshot[]
  /** Why the check call failed. */
  snapshotsError: ApiErrorKind | null
}

export type RowCheck =
  /** Checked automatically: the number of red flags its X-ray found. */
  | { state: 'checked'; reds: number; symbol: string }
  /** One of the most valuable, but its check didn't come back. Never counted as clean. */
  | { state: 'failed' }
  /** Not checked automatically; a tap checks it. */
  | { state: 'not_checked' }

export type HoldingRow = {
  mint: string
  uiAmount: number
  /** uiAmount × price in USD, or null without a price. */
  value: number | null
  /** Whether a price was asked for; false past the price cap or when pricing failed. */
  asked: boolean
  check: RowCheck
}

/**
 *  - checked:          the most valuable tokens were sent for a check (some may not have come back)
 *  - none_priced:      no token had a price, so nothing was checked automatically
 *  - prices_failed:    prices didn't load; the holdings are listed unranked
 *  - snapshots_failed: ranked by value, but the check call failed
 */
export type WalletOutcome = 'checked' | 'none_priced' | 'prices_failed' | 'snapshots_failed'

export type WalletView = {
  /** The most valuable tokens: checked ones riskiest first (red flags, then value), then the ones that failed. */
  top: HoldingRow[]
  /** Everything else, by value; then unpriced: the ones asked about, then the ones past the cap, in wallet order. */
  rest: HoldingRow[]
  outcome: WalletOutcome
  /** Why pricing or checking failed, for the failure outcomes. */
  error: ApiErrorKind | null
  counts: { checked: number; failed: number; flagged: number; top: number }
  /** How many mints were priced, out of how many the wallet holds. */
  priced: { count: number; total: number }
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const runs: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    runs.push(items.slice(i, i + size))
  }
  return runs
}

/**
 * The mints to price. Values aren't known before pricing, so a wallet within PRICE_LIMIT is priced whole, in
 * wallet order. A bigger one gets its well-known mints first, wherever the RPC listed them, then the rest in
 * wallet order up to the limit.
 */
export function mintsToPrice(holdings: readonly Holding[]): string[] {
  const mints = holdings.map((h) => h.mint)
  if (mints.length <= PRICE_LIMIT) {
    return mints
  }
  const pinned = mints.filter((m) => WELL_KNOWN.has(m))
  const others = mints.filter((m) => !WELL_KNOWN.has(m))
  return [...pinned, ...others].slice(0, PRICE_LIMIT)
}

/** A price the ranking can use: a positive finite number. */
function usablePrice(prices: Record<string, number | null>, mint: string): number | null {
  const price = prices[mint]
  return typeof price === 'number' && Number.isFinite(price) && price > 0 ? price : null
}

function valueOf(holding: Holding, prices: Record<string, number | null>): number | null {
  const price = usablePrice(prices, holding.mint)
  return price === null ? null : holding.uiAmount * price
}

/** Larger value first; ties by mint so the order is stable from one run to the next. */
const byValue = (a: { mint: string; value: number | null }, b: { mint: string; value: number | null }) =>
  (b.value ?? 0) - (a.value ?? 0) || (a.mint < b.mint ? -1 : a.mint > b.mint ? 1 : 0)

/** The mints to check automatically: priced, by uiAmount × price, at most CHECK_LIMIT. */
export function pickTop(holdings: readonly Holding[], prices: Record<string, number | null>): string[] {
  return holdings
    .map((h) => ({ mint: h.mint, value: valueOf(h, prices) }))
    .filter((h): h is { mint: string; value: number } => h.value !== null && h.value > 0)
    .sort(byValue)
    .slice(0, CHECK_LIMIT)
    .map((h) => h.mint)
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0

/** The snapshots worth believing: well-formed, for a mint we asked about, the first one per mint. */
function readSnapshots(snapshots: readonly unknown[], asked: ReadonlySet<string>): Map<string, Snapshot> {
  const byMint = new Map<string, Snapshot>()
  for (const item of snapshots) {
    if (typeof item !== 'object' || item === null) {
      continue
    }
    const s = item as Partial<Snapshot>
    if (typeof s.address !== 'string' || !asked.has(s.address) || byMint.has(s.address)) {
      continue
    }
    if (!isCount(s.reds) || typeof s.symbol !== 'string') {
      continue
    }
    byMint.set(s.address, s as Snapshot)
  }
  return byMint
}

/**
 * What the wallet screen shows, worked out from the holdings and what pricing and checking found.
 * `xray` is null when the check didn't run at all; that reads as a pricing failure.
 */
export function buildWalletView(holdings: readonly Holding[], xray: WalletXray | null): WalletView {
  const total = holdings.length

  if (xray === null || xray.pricesError !== null) {
    return {
      counts: { checked: 0, failed: 0, flagged: 0, top: 0 },
      error: xray?.pricesError ?? 'upstream',
      outcome: 'prices_failed',
      priced: { count: 0, total },
      rest: holdings.map((h) => ({ ...h, asked: false, check: { state: 'not_checked' }, value: null })),
      top: [],
    }
  }

  const asked = new Set(xray.pricedMints)
  const sent = new Set(xray.checkedMints)
  const snapshots = xray.snapshotsError === null ? readSnapshots(xray.snapshots, sent) : new Map<string, Snapshot>()

  const rows: HoldingRow[] = holdings.map((h) => {
    const snapshot = snapshots.get(h.mint)
    const check: RowCheck = snapshot
      ? { reds: snapshot.reds, state: 'checked', symbol: snapshot.symbol }
      : sent.has(h.mint)
        ? { state: 'failed' }
        : { state: 'not_checked' }
    return { asked: asked.has(h.mint), check, mint: h.mint, uiAmount: h.uiAmount, value: valueOf(h, xray.prices) }
  })

  const checked = rows.filter((r) => r.check.state === 'checked')
  const failed = rows.filter((r) => r.check.state === 'failed')
  const reds = (r: HoldingRow) => (r.check.state === 'checked' ? r.check.reds : 0)
  checked.sort((a, b) => reds(b) - reds(a) || byValue(a, b))
  failed.sort(byValue)

  const priced = rows.filter((r) => r.check.state === 'not_checked' && r.value !== null).sort(byValue)
  // Unpriced: the ones asked about (no price came back) before the ones past the cap, each in wallet order.
  const unpriced = rows.filter((r) => r.check.state === 'not_checked' && r.value === null)
  const unpricedInOrder = [...unpriced.filter((r) => r.asked), ...unpriced.filter((r) => !r.asked)]

  return {
    counts: {
      checked: checked.length,
      failed: failed.length,
      flagged: checked.filter((r) => reds(r) > 0).length,
      top: sent.size,
    },
    error: xray.snapshotsError,
    outcome: sent.size === 0 ? 'none_priced' : xray.snapshotsError !== null ? 'snapshots_failed' : 'checked',
    priced: { count: xray.pricedMints.length, total },
    rest: [...priced, ...unpricedInOrder],
    top: [...checked, ...failed],
  }
}
