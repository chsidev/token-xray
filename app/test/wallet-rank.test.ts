import type { Snapshot } from '@xray/shared'
import { describe, expect, it } from 'vitest'

import type { Holding } from '@/features/wallet/holdings'
import {
  buildWalletView,
  CHECK_LIMIT,
  chunk,
  mintsToPrice,
  pickTop,
  PRICE_CHUNK,
  PRICE_LIMIT,
  type WalletXray,
} from '@/features/wallet/rank'

/** A valid-looking, distinct mint address for index `i`. */
const mint = (i: number) => `Mint${String(i).padStart(4, '0')}`.padEnd(44, 'x').replace(/0/g, 'o').replace(/l/g, 'L')

const holding = (i: number, uiAmount = 1): Holding => ({ mint: mint(i), uiAmount })

const snapshot = (address: string, reds: number, symbol = 'TKN'): Snapshot => ({
  address,
  at: '2026-12-10T00:00:00.000Z',
  priceUsd: 1,
  reds,
  symbol,
  totalReserveUsd: 1_000_000,
})

const xray = (overrides: Partial<WalletXray>): WalletXray => ({
  checkedMints: [],
  pricedMints: [],
  prices: {},
  pricesError: null,
  snapshots: [],
  snapshotsError: null,
  ...overrides,
})

describe('the budget', () => {
  it('prices in chunks of 100, at most 200 mints, and checks at most 10', () => {
    expect(PRICE_CHUNK).toBe(100)
    expect(PRICE_LIMIT).toBe(200)
    expect(CHECK_LIMIT).toBe(10)
  })

  it('chunks a list into runs of at most the size, in order', () => {
    expect(chunk([], 100)).toEqual([])
    expect(chunk([1, 2, 3], 2)).toEqual([[1, 2], [3]])
    const mints = Array.from({ length: 200 }, (_, i) => mint(i))
    const runs = chunk(mints, PRICE_CHUNK)
    expect(runs.map((r) => r.length)).toEqual([100, 100])
    expect(runs.flat()).toEqual(mints)
  })

  it('prices every mint of a small wallet, in wallet order', () => {
    const holdings = [holding(3), holding(1), holding(2)]
    expect(mintsToPrice(holdings)).toEqual([mint(3), mint(1), mint(2)])
  })

  it('prices only the first 200 mints of a bigger wallet', () => {
    const holdings = Array.from({ length: 340 }, (_, i) => holding(i))
    const mints = mintsToPrice(holdings)
    expect(mints).toHaveLength(200)
    expect(mints).toEqual(holdings.slice(0, 200).map((h) => h.mint))
  })
})

describe('pickTop', () => {
  it('takes the 10 most valuable priced holdings, by uiAmount × price', () => {
    const holdings = Array.from({ length: 14 }, (_, i) => holding(i, 10))
    // Price i + 1, so holding 13 is worth the most.
    const prices = Object.fromEntries(holdings.map((h, i) => [h.mint, i + 1]))

    expect(pickTop(holdings, prices)).toEqual([13, 12, 11, 10, 9, 8, 7, 6, 5, 4].map(mint))
  })

  it('weighs the amount held, not the price alone', () => {
    const holdings = [holding(1, 1), holding(2, 1_000_000)]
    expect(pickTop(holdings, { [mint(1)]: 100, [mint(2)]: 0.001 })).toEqual([mint(2), mint(1)])
  })

  it('never picks a token without a usable price', () => {
    const holdings = [holding(1), holding(2), holding(3), holding(4), holding(5)]
    const prices: Record<string, number | null> = {
      [mint(1)]: null,
      [mint(2)]: 0,
      [mint(3)]: -4,
      [mint(4)]: Number.NaN,
      // mint(5) missing entirely
    }
    expect(pickTop(holdings, prices)).toEqual([])
  })

  it('takes fewer than 10 when fewer are priced', () => {
    const holdings = [holding(1), holding(2), holding(3)]
    expect(pickTop(holdings, { [mint(1)]: 2, [mint(3)]: 5 })).toEqual([mint(3), mint(1)])
  })
})

describe('buildWalletView: rows', () => {
  it('sorts checked rows by red flags, then by value', () => {
    const holdings = [holding(1, 1), holding(2, 1), holding(3, 1), holding(4, 1)]
    const prices = { [mint(1)]: 400, [mint(2)]: 300, [mint(3)]: 200, [mint(4)]: 100 }
    const view = buildWalletView(
      holdings,
      xray({
        checkedMints: [mint(1), mint(2), mint(3), mint(4)],
        pricedMints: holdings.map((h) => h.mint),
        prices,
        snapshots: [
          snapshot(mint(1), 0, 'A'),
          snapshot(mint(2), 2, 'B'),
          snapshot(mint(3), 0, 'C'),
          snapshot(mint(4), 2, 'D'),
        ],
      }),
    )

    expect(view.top.map((r) => r.mint)).toEqual([mint(2), mint(4), mint(1), mint(3)])
    expect(view.top[0]).toEqual({
      asked: true,
      check: { reds: 2, state: 'checked', symbol: 'B' },
      mint: mint(2),
      uiAmount: 1,
      value: 300,
    })
    expect(view.rest).toEqual([])
  })

  it('lists a top-10 token the Worker left out as one it couldn’t check, after the checked ones', () => {
    const holdings = [holding(1), holding(2), holding(3)]
    const prices = { [mint(1)]: 900, [mint(2)]: 50, [mint(3)]: 10 }
    const view = buildWalletView(
      holdings,
      xray({
        checkedMints: [mint(1), mint(2), mint(3)],
        pricedMints: holdings.map((h) => h.mint),
        prices,
        snapshots: [snapshot(mint(2), 0), snapshot(mint(3), 1)],
      }),
    )

    expect(view.top.map((r) => [r.mint, r.check.state])).toEqual([
      [mint(3), 'checked'],
      [mint(2), 'checked'],
      [mint(1), 'failed'],
    ])
    expect(view.counts).toEqual({ checked: 2, failed: 1, flagged: 1, top: 3 })
  })

  it('lists everything outside the top 10 below it, by value, unpriced last', () => {
    const holdings = Array.from({ length: 13 }, (_, i) => holding(i, 1))
    // 0..10 priced (value i + 1), 11 and 12 unpriced.
    const prices: Record<string, number | null> = Object.fromEntries(
      holdings.slice(0, 11).map((h, i) => [h.mint, i + 1]),
    )
    prices[mint(11)] = null
    const top = pickTop(holdings, prices)
    const view = buildWalletView(
      holdings,
      xray({
        checkedMints: top,
        pricedMints: holdings.map((h) => h.mint),
        prices,
        snapshots: top.map((m) => snapshot(m, 0)),
      }),
    )

    expect(view.top).toHaveLength(10)
    expect(view.rest.map((r) => r.mint)).toEqual([mint(0), mint(11), mint(12)])
    expect(view.rest.map((r) => r.value)).toEqual([1, null, null])
    expect(view.rest.every((r) => r.check.state === 'not_checked')).toBe(true)
  })

  it('marks tokens past the 200 cap as not priced, after the ones that have no price', () => {
    const holdings = Array.from({ length: 203 }, (_, i) => holding(i))
    const pricedMints = mintsToPrice(holdings)
    const prices: Record<string, number | null> = Object.fromEntries(pricedMints.map((m) => [m, null]))
    prices[mint(5)] = 3
    const view = buildWalletView(
      holdings,
      xray({ checkedMints: [mint(5)], pricedMints, prices, snapshots: [snapshot(mint(5), 0)] }),
    )

    expect(view.top.map((r) => r.mint)).toEqual([mint(5)])
    expect(view.rest).toHaveLength(202)
    expect(view.rest.slice(-3).map((r) => [r.mint, r.asked])).toEqual([
      [mint(200), false],
      [mint(201), false],
      [mint(202), false],
    ])
    expect(view.rest[0]?.asked).toBe(true)
    expect(view.priced).toEqual({ count: 200, total: 203 })
  })

  it('ignores snapshots it didn’t ask for and malformed ones', () => {
    const holdings = [holding(1), holding(2)]
    const view = buildWalletView(
      holdings,
      xray({
        checkedMints: [mint(1), mint(2)],
        pricedMints: [mint(1), mint(2)],
        prices: { [mint(1)]: 2, [mint(2)]: 1 },
        snapshots: [
          snapshot(mint(9), 3),
          { ...snapshot(mint(1), 0), reds: -1 },
          { ...snapshot(mint(1), 0), reds: 1.5 },
          { ...snapshot(mint(2), 0), symbol: 7 as unknown as string },
          null as unknown as Snapshot,
        ],
      }),
    )

    expect(view.top.map((r) => r.check.state)).toEqual(['failed', 'failed'])
  })
})

describe('buildWalletView: outcomes', () => {
  const holdings = [holding(1), holding(2), holding(3)]

  it('checked: counts flagged, checked and failed tokens', () => {
    const view = buildWalletView(
      holdings,
      xray({
        checkedMints: [mint(1), mint(2)],
        pricedMints: holdings.map((h) => h.mint),
        prices: { [mint(1)]: 5, [mint(2)]: 4, [mint(3)]: null },
        snapshots: [snapshot(mint(1), 2), snapshot(mint(2), 0)],
      }),
    )
    expect(view.outcome).toBe('checked')
    expect(view.counts).toEqual({ checked: 2, failed: 0, flagged: 1, top: 2 })
    expect(view.error).toBeNull()
  })

  it('none_priced: nothing had a price, so nothing was checked and every token is listed', () => {
    const view = buildWalletView(
      holdings,
      xray({ pricedMints: holdings.map((h) => h.mint), prices: { [mint(1)]: null } }),
    )
    expect(view.outcome).toBe('none_priced')
    expect(view.top).toEqual([])
    expect(view.rest.map((r) => r.mint)).toEqual(holdings.map((h) => h.mint))
  })

  it('prices_failed: lists the holdings unranked, in wallet order, with no value', () => {
    const view = buildWalletView(
      holdings,
      xray({ pricedMints: holdings.map((h) => h.mint), pricesError: 'rate_limited' }),
    )
    expect(view.outcome).toBe('prices_failed')
    expect(view.error).toBe('rate_limited')
    expect(view.top).toEqual([])
    expect(view.rest.map((r) => [r.mint, r.value, r.check.state])).toEqual(
      holdings.map((h) => [h.mint, null, 'not_checked']),
    )
  })

  it('prices_failed also covers a check that didn’t run at all', () => {
    const view = buildWalletView(holdings, null)
    expect(view.outcome).toBe('prices_failed')
    expect(view.error).toBe('upstream')
    expect(view.rest).toHaveLength(3)
  })

  it('snapshots_failed: ranks by value but counts the top tokens as unchecked, never clean', () => {
    const view = buildWalletView(
      holdings,
      xray({
        checkedMints: [mint(2), mint(1)],
        pricedMints: holdings.map((h) => h.mint),
        prices: { [mint(1)]: 1, [mint(2)]: 9 },
        snapshotsError: 'offline',
      }),
    )
    expect(view.outcome).toBe('snapshots_failed')
    expect(view.error).toBe('offline')
    expect(view.top.map((r) => [r.mint, r.check.state])).toEqual([
      [mint(2), 'failed'],
      [mint(1), 'failed'],
    ])
    expect(view.counts).toEqual({ checked: 0, failed: 2, flagged: 0, top: 2 })
    expect(view.rest.map((r) => r.mint)).toEqual([mint(3)])
  })
})
