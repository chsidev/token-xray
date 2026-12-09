import type { PricesResponse, Snapshot, SnapshotsResponse, XrayReport } from '@xray/shared'

import { ApiClientError, kindForStatus, parseRetryAfter } from '@/api/errors'
import { API_URL } from '@/lib/env'

/** Long enough for a cold keyless report (several CoinGecko calls), short enough that a dead network gives up. */
export const REQUEST_TIMEOUT_MS = 15_000

type JsonObject = Record<string, unknown>

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

type RequestOptions = { body?: string; headers?: Record<string, string>; method?: 'GET' | 'POST' }

/**
 * Calls the Worker and returns the parsed JSON body. Every failure becomes an ApiClientError, except when the
 * caller aborts: that rethrows as-is so react-query can treat it as a cancel, not an error.
 */
async function request(path: string, init: RequestOptions = {}, signal?: AbortSignal): Promise<unknown> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
  // The app has no key and never sends one: the Worker holds it.
  const headers = { accept: 'application/json', ...init.headers }

  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, { ...init, headers, signal: combined })
  } catch (cause) {
    if (signal?.aborted) {
      throw cause
    }
    throw new ApiClientError('offline', { cause })
  }

  if (!response.ok) {
    const retryAfterSec = response.status === 429 ? parseRetryAfter(response.headers.get('retry-after')) : undefined
    throw new ApiClientError(kindForStatus(response.status), { retryAfterSec, status: response.status })
  }

  try {
    return await response.json()
  } catch (cause) {
    if (signal?.aborted) {
      throw cause
    }
    // The body stopped arriving (timeout) or wasn't JSON.
    throw new ApiClientError(timeout.aborted ? 'offline' : 'upstream', { cause, status: response.status })
  }
}

const isCount = (value: unknown): boolean => typeof value === 'number' && Number.isFinite(value)

const isTxWindow = (value: unknown): boolean =>
  value === null ||
  (isObject(value) && isCount(value.buys) && isCount(value.sells) && isCount(value.buyers) && isCount(value.sellers))

/** Just enough shape to render and evaluate without crashing; anything less is treated as a bad answer. */
export function isXrayReport(value: unknown): value is XrayReport {
  return (
    isObject(value) &&
    typeof value.address === 'string' &&
    typeof value.fetchedAt === 'string' &&
    Array.isArray(value.partial) &&
    isObject(value.token) &&
    typeof value.token.name === 'string' &&
    typeof value.token.symbol === 'string' &&
    isObject(value.security) &&
    isObject(value.liquidity) &&
    isObject(value.liquidity.tx) &&
    isTxWindow(value.liquidity.tx.h1) &&
    isTxWindow(value.liquidity.tx.h24) &&
    isObject(value.community)
  )
}

/** The X-ray report for a token or pool address. */
export async function getReport(address: string, signal?: AbortSignal): Promise<XrayReport> {
  const body = await request(`/v1/xray/${encodeURIComponent(address)}`, {}, signal)
  if (!isXrayReport(body)) {
    throw new ApiClientError('upstream', { status: 200 })
  }
  return body
}

function postJson(path: string, payload: unknown, signal?: AbortSignal): Promise<unknown> {
  return request(
    path,
    { body: JSON.stringify(payload), headers: { 'content-type': 'application/json' }, method: 'POST' },
    signal,
  )
}

/** Light snapshots (price, liquidity, red-flag count) for up to `API_LIMITS.snapshotsMax` addresses. */
export async function postSnapshots(addresses: string[], signal?: AbortSignal): Promise<Snapshot[]> {
  const body = await postJson('/v1/snapshots', { addresses }, signal)
  if (!isObject(body) || !Array.isArray(body.snapshots)) {
    throw new ApiClientError('upstream', { status: 200 })
  }
  return (body as SnapshotsResponse).snapshots
}

/** USD prices for up to `API_LIMITS.pricesMax` addresses; null where there is no price. */
export async function postPrices(addresses: string[], signal?: AbortSignal): Promise<Record<string, number | null>> {
  const body = await postJson('/v1/prices', { addresses }, signal)
  if (!isObject(body) || !isObject(body.prices)) {
    throw new ApiClientError('upstream', { status: 200 })
  }
  return (body as PricesResponse).prices
}
