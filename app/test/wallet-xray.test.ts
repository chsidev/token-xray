import type { Snapshot } from '@xray/shared'
import { describe, expect, it, vi } from 'vitest'

import { ApiClientError } from '@/api/errors'
import type { Holding } from '@/features/wallet/holdings'
import { xrayHoldings, type XrayDeps } from '@/features/wallet/xray-holdings'

const mint = (i: number) => `Mint${String(i).padStart(4, '0')}`.padEnd(44, 'x').replace(/0/g, 'o')
const holdings = (n: number, uiAmount = 1): Holding[] =>
  Array.from({ length: n }, (_, i) => ({ mint: mint(i), uiAmount }))

const snapshot = (address: string, reds = 0): Snapshot => ({
  address,
  at: '2026-12-10T00:00:00.000Z',
  priceUsd: 1,
  reds,
  symbol: 'TKN',
  totalReserveUsd: 1,
})

/** Prices every mint at (index + 1) and checks whatever it's sent, unless told otherwise; records each call. */
function deps(overrides: Partial<XrayDeps> = {}) {
  const prices = vi.fn<XrayDeps['prices']>(
    overrides.prices ??
      (async (mints) => Object.fromEntries(mints.map((m) => [m, Number(m.slice(4, 8).replace(/o/g, '0')) + 1]))),
  )
  const snapshots = vi.fn<XrayDeps['snapshots']>(
    overrides.snapshots ?? (async (mints) => mints.map((m) => snapshot(m))),
  )
  return { prices, snapshots }
}

describe('xrayHoldings', () => {
  it('prices a small wallet in one call and checks its priced tokens in one call', async () => {
    const d = deps()
    const result = await xrayHoldings(holdings(3), d)

    expect(d.prices).toHaveBeenCalledTimes(1)
    expect(d.prices.mock.calls[0]?.[0]).toEqual([mint(0), mint(1), mint(2)])
    expect(d.snapshots).toHaveBeenCalledTimes(1)
    expect(d.snapshots.mock.calls[0]?.[0]).toEqual([mint(2), mint(1), mint(0)])
    expect(result).toMatchObject({
      checkedMints: [mint(2), mint(1), mint(0)],
      pricedMints: [mint(0), mint(1), mint(2)],
      pricesError: null,
      snapshotsError: null,
    })
    expect(result.snapshots).toHaveLength(3)
  })

  it('prices 150 mints in chunks of 100 and 50, then checks only the 10 most valuable', async () => {
    const d = deps()
    const result = await xrayHoldings(holdings(150), d)

    expect(d.prices.mock.calls.map(([mints]) => mints.length)).toEqual([100, 50])
    expect(d.snapshots).toHaveBeenCalledTimes(1)
    expect(d.snapshots.mock.calls[0]?.[0]).toEqual([149, 148, 147, 146, 145, 144, 143, 142, 141, 140].map(mint))
    expect(Object.keys(result.prices)).toHaveLength(150)
  })

  it('never prices more than 200 mints', async () => {
    const d = deps()
    const result = await xrayHoldings(holdings(340), d)

    expect(d.prices.mock.calls.map(([mints]) => mints.length)).toEqual([100, 100])
    expect(d.prices.mock.calls.flatMap(([mints]) => mints)).toEqual(holdings(200).map((h) => h.mint))
    expect(result.pricedMints).toHaveLength(200)
  })

  it('makes no calls for an empty wallet', async () => {
    const d = deps()
    const result = await xrayHoldings([], d)

    expect(d.prices).not.toHaveBeenCalled()
    expect(d.snapshots).not.toHaveBeenCalled()
    expect(result.checkedMints).toEqual([])
  })

  it('skips the check call when nothing has a price', async () => {
    const d = deps({ prices: vi.fn(async (mints: string[]) => Object.fromEntries(mints.map((m) => [m, null]))) })
    const result = await xrayHoldings(holdings(4), d)

    expect(d.snapshots).not.toHaveBeenCalled()
    expect(result).toMatchObject({ checkedMints: [], pricesError: null, snapshotsError: null })
  })

  it('keeps a pricing failure, with its kind, and checks nothing', async () => {
    const d = deps({
      prices: vi.fn(async () => {
        throw new ApiClientError('rate_limited', { status: 429 })
      }),
    })
    const result = await xrayHoldings(holdings(3), d)

    expect(result.pricesError).toBe('rate_limited')
    expect(result.checkedMints).toEqual([])
    expect(d.snapshots).not.toHaveBeenCalled()
  })

  it('treats one failed price chunk as a pricing failure', async () => {
    let call = 0
    const d = deps({
      prices: vi.fn(async (mints: string[]) => {
        call += 1
        if (call === 2) {
          throw new ApiClientError('upstream', { status: 502 })
        }
        return Object.fromEntries(mints.map((m) => [m, 1]))
      }),
    })

    expect((await xrayHoldings(holdings(150), d)).pricesError).toBe('upstream')
  })

  it('keeps a check failure, with its kind, after ranking by price', async () => {
    const d = deps({
      snapshots: vi.fn(async () => {
        throw new ApiClientError('offline')
      }),
    })
    const result = await xrayHoldings(holdings(3), d)

    expect(result).toMatchObject({
      checkedMints: [mint(2), mint(1), mint(0)],
      pricesError: null,
      snapshots: [],
      snapshotsError: 'offline',
    })
  })

  it('calls an unexpected error from the Worker an upstream failure', async () => {
    const d = deps({
      snapshots: vi.fn(async () => {
        throw new Error('boom')
      }),
    })

    expect((await xrayHoldings(holdings(1), d)).snapshotsError).toBe('upstream')
  })

  it('passes a cancel through, so react-query treats it as a cancel', async () => {
    const controller = new AbortController()
    const abort = new DOMException('aborted', 'AbortError')
    const d = deps({
      prices: vi.fn(async () => {
        controller.abort(abort)
        throw abort
      }),
    })

    await expect(xrayHoldings(holdings(2), d, controller.signal)).rejects.toBe(abort)
  })

  it('hands the caller’s signal to every Worker call', async () => {
    const controller = new AbortController()
    const d = deps()
    await xrayHoldings(holdings(2), d, controller.signal)

    expect(d.prices.mock.calls[0]?.[1]).toBe(controller.signal)
    expect(d.snapshots.mock.calls[0]?.[1]).toBe(controller.signal)
  })
})
