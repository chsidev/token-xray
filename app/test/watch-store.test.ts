import { API_LIMITS, diffSnapshots, evaluate, type Snapshot, type Verdict, type XrayReport } from '@xray/shared'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createWatchStore,
  MAX_WATCHED,
  parseWatchList,
  watch,
  WATCH_FULL_MESSAGE,
  watchEntryFor,
  type WatchEntry,
  type WatchStorage,
} from '@/features/watch/store'

// MMKV is native; the app's storage module is swapped for a Map so the bound `watch` store can run in Node.
const disk = new Map<string, unknown>()
vi.mock('@/lib/storage', () => ({
  STORAGE_KEYS: { onboarded: 'xray.onboarded.v1', recent: 'xray.recent.v1', watch: 'xray.watch.v1' },
  readJson: (key: string) => disk.get(key),
  removeKey: (key: string) => disk.delete(key),
  writeJson: (key: string, value: unknown) => disk.set(key, JSON.parse(JSON.stringify(value))),
}))

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

/** A distinct valid address per index (base58, 32 characters). */
const addressNo = (i: number) => `${'1'.repeat(28)}${'ABCDEFGHJKLMNPQRSTUVWXYZabcdefgh'[i]}AAA`

const snapshot = (address: string, overrides: Partial<Snapshot> = {}): Snapshot => ({
  address,
  at: '2026-12-09T10:00:00.000Z',
  priceUsd: 1,
  reds: 0,
  symbol: 'TKN',
  totalReserveUsd: 500_000,
  ...overrides,
})

const entry = (address: string, overrides: Partial<WatchEntry> = {}): WatchEntry => ({
  addedAt: '2026-12-09T10:00:00.000Z',
  address,
  last: snapshot(address),
  name: 'Token',
  symbol: 'TKN',
  ...overrides,
})

/** Storage that round-trips through JSON, like MMKV does. */
function memoryStorage(initial?: unknown): WatchStorage & { value: () => unknown } {
  let value: unknown = initial
  return {
    read: () => value,
    remove: () => {
      value = undefined
    },
    value: () => value,
    write: (entries) => {
      value = JSON.parse(JSON.stringify(entries))
    },
  }
}

describe('watch store', () => {
  it('starts empty', () => {
    const store = createWatchStore(memoryStorage())
    expect(store.list()).toEqual([])
    expect(store.has(USDC)).toBe(false)
  })

  it('adds newest first, and has() knows what is watched', () => {
    const store = createWatchStore(memoryStorage())
    expect(store.add(entry(USDC))).toBe('added')
    expect(store.add(entry(BONK))).toBe('added')
    expect(store.list().map((e) => e.address)).toEqual([BONK, USDC])
    expect(store.has(USDC)).toBe(true)
    expect(store.has(addressNo(0))).toBe(false)
  })

  it('adding a token already watched keeps its baseline instead of resetting it', () => {
    const store = createWatchStore(memoryStorage())
    store.add(entry(USDC, { last: snapshot(USDC, { totalReserveUsd: 900_000 }) }))
    expect(store.add(entry(USDC, { last: snapshot(USDC, { totalReserveUsd: 1 }) }))).toBe('already')
    expect(store.list()).toEqual([entry(USDC, { last: snapshot(USDC, { totalReserveUsd: 900_000 }) })])
  })

  it('watches at most 10: an 11th add is refused and the list is unchanged', () => {
    const store = createWatchStore(memoryStorage())
    for (let i = 0; i < 10; i++) {
      expect(store.add(entry(addressNo(i)))).toBe('added')
    }
    const before = store.list()
    expect(store.add(entry(USDC))).toBe('full')
    expect(store.list()).toBe(before)
    expect(store.has(USDC)).toBe(false)
    expect(MAX_WATCHED).toBe(10)
  })

  it('says the limit in the exact words the brief gives', () => {
    expect(WATCH_FULL_MESSAGE).toBe('You can watch up to 10 tokens.')
  })

  it('fits the whole watchlist in one snapshots request', () => {
    expect(MAX_WATCHED).toBeLessThanOrEqual(API_LIMITS.snapshotsMax)
  })

  it('a full list still answers "already" for a token on it', () => {
    const store = createWatchStore(memoryStorage())
    for (let i = 0; i < 10; i++) {
      store.add(entry(addressNo(i)))
    }
    expect(store.add(entry(addressNo(3)))).toBe('already')
  })

  it('remove() takes the token off, and the last removal deletes the key', () => {
    const storage = memoryStorage()
    const store = createWatchStore(storage)
    store.add(entry(USDC))
    store.add(entry(BONK))
    store.remove(USDC)
    expect(store.list().map((e) => e.address)).toEqual([BONK])
    expect(store.has(USDC)).toBe(false)
    store.remove(BONK)
    expect(store.list()).toEqual([])
    expect(storage.value()).toBeUndefined()
  })

  it('removing a token that is not watched changes nothing and tells no one', () => {
    const store = createWatchStore(memoryStorage())
    store.add(entry(USDC))
    const listener = vi.fn()
    store.subscribe(listener)
    const before = store.list()
    store.remove(BONK)
    expect(store.list()).toBe(before)
    expect(listener).not.toHaveBeenCalled()
  })

  it('refuses an entry that is not well formed instead of storing it', () => {
    const storage = memoryStorage()
    const store = createWatchStore(storage)
    expect(store.add(entry('not-an-address'))).toBe('invalid')
    expect(store.add({ ...entry(USDC), last: snapshot(BONK) })).toBe('invalid')
    expect(store.list()).toEqual([])
    expect(storage.value()).toBeUndefined()
  })

  it('persists, so a fresh store (next launch, or the background task) reads the same list', () => {
    const storage = memoryStorage()
    const first = createWatchStore(storage)
    first.add(entry(USDC))
    first.add(entry(BONK))
    expect(createWatchStore(storage).list()).toEqual(first.list())
  })

  it('tells subscribers when the list changes, and returns the same array until it does', () => {
    const store = createWatchStore(memoryStorage())
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)
    const before = store.list()
    expect(store.list()).toBe(before)
    store.add(entry(USDC))
    expect(listener).toHaveBeenCalledTimes(1)
    const after = store.list()
    expect(after).not.toBe(before)
    expect(store.list()).toBe(after)
    unsubscribe()
    store.remove(USDC)
    expect(listener).toHaveBeenCalledTimes(1)
  })
})

describe('record() (the result of a check)', () => {
  it("replaces each watched token's last snapshot and keeps the order", () => {
    const store = createWatchStore(memoryStorage())
    store.add(entry(USDC))
    store.add(entry(BONK))
    const fresh = snapshot(USDC, { at: '2026-12-09T11:00:00.000Z', reds: 2, totalReserveUsd: 10 })
    store.record([fresh])
    expect(store.list()).toEqual([entry(BONK), entry(USDC, { last: fresh })])
  })

  it('ignores snapshots of tokens that are not watched (removed while a check ran) and malformed ones', () => {
    const storage = memoryStorage()
    const store = createWatchStore(storage)
    store.add(entry(USDC))
    const listener = vi.fn()
    store.subscribe(listener)
    const before = store.list()
    store.record([snapshot(BONK), { ...snapshot(USDC), reds: -1 }])
    expect(store.list()).toBe(before)
    expect(listener).not.toHaveBeenCalled()
  })

  it('is persisted', () => {
    const storage = memoryStorage()
    const store = createWatchStore(storage)
    store.add(entry(USDC))
    store.record([snapshot(USDC, { priceUsd: 0.5 })])
    expect(createWatchStore(storage).list()[0]!.last!.priceUsd).toBe(0.5)
  })
})

describe('reading stored data (validated, never cast)', () => {
  it('treats anything but an array as empty', () => {
    for (const raw of [undefined, null, 'x', 42, { address: USDC }]) {
      expect(parseWatchList(raw)).toEqual([])
    }
  })

  it('drops malformed entries and keeps the good ones in order', () => {
    const good = entry(USDC)
    const nullable = entry(BONK, { last: snapshot(BONK, { priceUsd: null, totalReserveUsd: null }) })
    const stored = [
      null,
      'EPjF',
      entry('not-an-address'),
      { ...entry(BONK), symbol: 7 },
      { ...entry(BONK), name: undefined },
      { ...entry(BONK), addedAt: 'yesterday' },
      { ...entry(BONK), last: undefined },
      { ...entry(BONK), last: 'snapshot' },
      // The baseline has to be about the same token, or the next diff compares two different coins.
      { ...entry(BONK), last: snapshot(USDC) },
      { ...entry(BONK), last: { ...snapshot(BONK), symbol: undefined } },
      { ...entry(BONK), last: { ...snapshot(BONK), priceUsd: '1' } },
      { ...entry(BONK), last: { ...snapshot(BONK), priceUsd: Number.NaN } },
      { ...entry(BONK), last: { ...snapshot(BONK), priceUsd: -1 } },
      { ...entry(BONK), last: { ...snapshot(BONK), totalReserveUsd: Number.POSITIVE_INFINITY } },
      { ...entry(BONK), last: { ...snapshot(BONK), totalReserveUsd: undefined } },
      { ...entry(BONK), last: { ...snapshot(BONK), reds: 1.5 } },
      { ...entry(BONK), last: { ...snapshot(BONK), reds: -1 } },
      { ...entry(BONK), last: { ...snapshot(BONK), at: 'soon' } },
      good,
      nullable,
    ]
    expect(parseWatchList(stored)).toEqual([good, nullable])
  })

  it('drops extra fields from stored entries and snapshots', () => {
    const stored = [{ ...entry(USDC), extra: 'x', last: { ...snapshot(USDC), extra: 1 } }]
    expect(parseWatchList(stored)).toEqual([entry(USDC)])
  })

  it('keeps the first entry for an address stored twice, and at most 10', () => {
    const stored = [entry(USDC, { name: 'newer' }), entry(USDC, { name: 'older' })]
    expect(parseWatchList(stored)).toEqual([entry(USDC, { name: 'newer' })])
    const tooMany = Array.from({ length: 15 }, (_, i) => entry(addressNo(i)))
    expect(parseWatchList(tooMany)).toHaveLength(10)
  })

  it('a store over damaged data shows the good part, and the next change writes a clean list', () => {
    const storage = memoryStorage([{ broken: true }, entry(USDC)])
    const store = createWatchStore(storage)
    expect(store.list()).toEqual([entry(USDC)])
    store.add(entry(BONK))
    expect(storage.value()).toEqual([entry(BONK), entry(USDC)])
  })
})

describe('the app store', () => {
  beforeEach(() => disk.clear())

  it('keeps the list under xray.watch.v1', () => {
    watch.add(entry(USDC))
    expect(disk.get('xray.watch.v1')).toEqual([entry(USDC)])
    watch.remove(USDC)
    expect(disk.has('xray.watch.v1')).toBe(false)
  })
})

describe('watchEntryFor (R67: the baseline comes from the report on screen)', () => {
  const NOW = new Date('2026-12-09T12:00:00.000Z')
  const window = (buys: number, sells: number) => ({ buyers: buys, buys, sellers: sells, sells })

  /** A report with a red flag (thin liquidity), the same shape shared's verdict tests use. */
  function report(): XrayReport {
    const ago = new Date(NOW.getTime() - 90 * 86_400_000).toISOString()
    return {
      address: BONK,
      community: { susReports: 0 },
      fetchedAt: NOW.toISOString(),
      liquidity: {
        oldestPoolCreatedAt: ago,
        poolCount: 3,
        topPool: {
          address: 'Pool',
          createdAt: ago,
          dex: 'raydium',
          h1: window(100, 80),
          h24: window(1000, 900),
          lockedLiquidityPct: 95,
          reserveUsd: 4_000,
        },
        totalReserveUsd: 4_200,
        tx: { h1: window(100, 80), h24: window(1000, 900) },
      },
      partial: [],
      resolvedFrom: 'pool',
      security: {
        developerHoldingPct: 1,
        freezeAuthority: 'no',
        gtScore: 90,
        gtVerified: false,
        holdersCount: 5000,
        isHoneypot: false,
        mintAuthority: 'no',
        top10Pct: 20,
      },
      token: {
        change24hPct: 1,
        coingeckoCoinId: null,
        imageUrl: null,
        name: 'Bonk',
        priceUsd: 0.00002,
        symbol: 'BONK',
      },
    }
  }

  it('maps price, reserve total, red flags and now, with no network call', () => {
    const verdict = { reds: 3, yellows: 1 } as Verdict
    expect(watchEntryFor(report(), verdict, NOW)).toEqual({
      addedAt: '2026-12-09T12:00:00.000Z',
      address: BONK,
      last: {
        address: BONK,
        at: '2026-12-09T12:00:00.000Z',
        priceUsd: 0.00002,
        reds: 3,
        symbol: 'BONK',
        totalReserveUsd: 4_200,
      },
      name: 'Bonk',
      symbol: 'BONK',
    })
  })

  it('is keyed by the token the report is about, even when the person opened a pool link', () => {
    expect(watchEntryFor(report(), evaluate(report(), NOW), NOW).address).toBe(report().address)
  })

  it('does not alert on the first check when nothing changed (the Worker uses the same evaluate and reserve total)', () => {
    const r = report()
    const verdict = evaluate(r, NOW)
    expect(verdict.reds).toBeGreaterThan(0)
    const seeded = watchEntryFor(r, verdict, NOW)
    // What /v1/snapshots answers for the same data a minute later.
    const later = new Date(NOW.getTime() + 60_000)
    const fromWorker: Snapshot = {
      address: r.address,
      at: later.toISOString(),
      priceUsd: r.token.priceUsd,
      reds: evaluate(r, later).reds,
      symbol: r.token.symbol,
      totalReserveUsd: r.liquidity.totalReserveUsd,
    }
    expect(diffSnapshots(seeded.last!, fromWorker)).toBeNull()
  })

  it('R102: seeds no baseline from a report whose info or pools call failed; the first full check sets it', () => {
    const NOTHING_SEEDED = [['info'], ['pools'], ['info', 'pools'], ['pools', 'price']]
    for (const partial of NOTHING_SEEDED) {
      const r = { ...report(), partial }
      const seeded = watchEntryFor(r, evaluate(r, NOW), NOW)
      expect(seeded).toMatchObject({ address: BONK, last: null, name: 'Bonk', symbol: 'BONK' })
    }
  })

  it('still seeds from a report missing only the pool detail or the name, which hide no red flag', () => {
    for (const partial of [['pool'], ['token'], ['pool', 'token']]) {
      const r = { ...report(), partial }
      expect(watchEntryFor(r, evaluate(r, NOW), NOW).last).toMatchObject({ address: BONK, reds: evaluate(r, NOW).reds })
    }
  })

  it('stores an entry still waiting for its first full check, and reads it back after a restart', () => {
    const r = { ...report(), partial: ['info'] }
    const storage = memoryStorage()
    expect(createWatchStore(storage).add(watchEntryFor(r, evaluate(r, NOW), NOW))).toBe('added')
    expect(createWatchStore(storage).list()).toEqual([expect.objectContaining({ address: BONK, last: null })])
  })

  it('stores a token with no price or liquidity data as nulls, and that entry is accepted', () => {
    const r = report()
    r.token.priceUsd = null
    r.liquidity.totalReserveUsd = null
    const store = createWatchStore(memoryStorage())
    expect(store.add(watchEntryFor(r, evaluate(r, NOW), NOW))).toBe('added')
    expect(store.list()[0]!.last).toMatchObject({ priceUsd: null, totalReserveUsd: null })
  })
})
