import type { Snapshot } from '@xray/shared'

import { postPrices, postSnapshots } from '@/api/client'
import { ApiClientError, type ApiErrorKind } from '@/api/errors'
import type { Holding } from '@/features/wallet/holdings'
import { chunk, mintsToPrice, pickTop, PRICE_CHUNK, type WalletXray } from '@/features/wallet/rank'

/** The two Worker calls; tests pass their own. */
export type XrayDeps = {
  prices: (mints: string[], signal?: AbortSignal) => Promise<Record<string, number | null>>
  snapshots: (mints: string[], signal?: AbortSignal) => Promise<Snapshot[]>
}

const workerDeps: XrayDeps = { prices: postPrices, snapshots: postSnapshots }

const kindOf = (error: unknown): ApiErrorKind => (error instanceof ApiClientError ? error.kind : 'upstream')

/**
 * Prices the wallet's holdings (at most 200 mints, 100 per call), then checks the 10 most valuable in one
 * snapshots call. Only mints go to the Worker, never the wallet address.
 *
 * A Worker failure is kept in the result rather than thrown, so the holdings can still be listed. A cancel by
 * `signal` is rethrown as-is.
 */
export async function xrayHoldings(
  holdings: readonly Holding[],
  deps: XrayDeps = workerDeps,
  signal?: AbortSignal,
): Promise<WalletXray> {
  const pricedMints = mintsToPrice(holdings)
  const result: WalletXray = {
    checkedMints: [],
    pricedMints,
    prices: {},
    pricesError: null,
    snapshots: [],
    snapshotsError: null,
  }
  if (pricedMints.length === 0) {
    return result
  }

  try {
    const answers = await Promise.all(chunk(pricedMints, PRICE_CHUNK).map((mints) => deps.prices(mints, signal)))
    result.prices = Object.assign({}, ...answers)
  } catch (error) {
    if (signal?.aborted) {
      throw error
    }
    return { ...result, pricesError: kindOf(error) }
  }

  result.checkedMints = pickTop(holdings, result.prices)
  if (result.checkedMints.length === 0) {
    return result
  }

  try {
    result.snapshots = await deps.snapshots(result.checkedMints, signal)
  } catch (error) {
    if (signal?.aborted) {
      throw error
    }
    result.snapshotsError = kindOf(error)
  }
  return result
}
