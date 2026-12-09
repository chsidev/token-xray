import { evaluate, type Verdict, type XrayReport } from '@xray/shared'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  checkedAgo,
  createRecentStore,
  MAX_RECENT,
  parseRecentList,
  recent,
  recentEntryFor,
  recentSummary,
  type RecentEntry,
  type RecentStorage,
} from '@/features/input/recent'

// MMKV is native; the app's storage module is swapped for a Map so the bound `recent` store can run in Node.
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

const entry = (address: string, overrides: Partial<RecentEntry> = {}): RecentEntry => ({
  address,
  at: '2026-12-09T10:00:00.000Z',
  name: 'Token',
  reds: 0,
  symbol: 'TKN',
  tone: 'green',
  yellows: 0,
  ...overrides,
})

/** Storage that round-trips through JSON, like MMKV does. */
function memoryStorage(initial?: unknown): RecentStorage & { value: () => unknown } {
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

describe('recent store', () => {
  it('starts empty', () => {
    expect(createRecentStore(memoryStorage()).list()).toEqual([])
  })

  it('adds newest first', () => {
    const store = createRecentStore(memoryStorage())
    store.add(entry(USDC))
    store.add(entry(BONK))
    expect(store.list().map((e) => e.address)).toEqual([BONK, USDC])
  })

  it('checking a token again moves it to the top and updates it', () => {
    const store = createRecentStore(memoryStorage())
    store.add(entry(USDC, { reds: 0, tone: 'yellow', yellows: 3 }))
    store.add(entry(BONK))
    store.add(entry(USDC, { at: '2026-12-09T11:00:00.000Z', reds: 1, tone: 'red', yellows: 2 }))
    expect(store.list()).toEqual([
      entry(USDC, { at: '2026-12-09T11:00:00.000Z', reds: 1, tone: 'red', yellows: 2 }),
      entry(BONK),
    ])
  })

  it('keeps at most 20, dropping the oldest', () => {
    const store = createRecentStore(memoryStorage())
    for (let i = 0; i < MAX_RECENT + 5; i++) {
      store.add(entry(addressNo(i)))
    }
    const addresses = store.list().map((e) => e.address)
    expect(MAX_RECENT).toBe(20)
    expect(addresses).toHaveLength(20)
    expect(addresses[0]).toBe(addressNo(24))
    expect(addresses[19]).toBe(addressNo(5))
  })

  it('persists, so a fresh store (next launch) reads the same list', () => {
    const storage = memoryStorage()
    const first = createRecentStore(storage)
    first.add(entry(USDC))
    first.add(entry(BONK))
    expect(createRecentStore(storage).list()).toEqual(first.list())
  })

  it('ignores an entry that is not well formed instead of storing it', () => {
    const storage = memoryStorage()
    const store = createRecentStore(storage)
    store.add(entry('not-an-address'))
    expect(store.list()).toEqual([])
    expect(storage.value()).toBeUndefined()
  })

  it('clear() empties the list and removes the key', () => {
    const storage = memoryStorage()
    const store = createRecentStore(storage)
    store.add(entry(USDC))
    store.clear()
    expect(store.list()).toEqual([])
    expect(storage.value()).toBeUndefined()
  })

  it('tells subscribers when the list changes, and returns the same array until it does', () => {
    const store = createRecentStore(memoryStorage())
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)
    const before = store.list()
    expect(store.list()).toBe(before)
    store.add(entry(USDC))
    expect(listener).toHaveBeenCalledTimes(1)
    expect(store.list()).not.toBe(before)
    unsubscribe()
    store.clear()
    expect(listener).toHaveBeenCalledTimes(1)
  })
})

describe('reading stored data (validated, never cast)', () => {
  it('treats anything but an array as empty', () => {
    for (const raw of [undefined, null, 'x', 42, { address: USDC }]) {
      expect(parseRecentList(raw)).toEqual([])
    }
  })

  it('drops malformed entries and keeps the good ones in order', () => {
    const good = entry(USDC, { reds: 2, tone: 'red', yellows: 1 })
    const stored = [
      null,
      'EPjF',
      entry('not-an-address'),
      { ...entry(BONK), symbol: 7 },
      { ...entry(BONK), name: undefined },
      { ...entry(BONK), reds: -1 },
      { ...entry(BONK), yellows: 1.5 },
      { ...entry(BONK), tone: 'purple' },
      { ...entry(BONK), at: 'yesterday' },
      { ...entry(BONK), at: undefined },
      // A chip has to say the count for its tone: "0 red flags" can't be shown.
      entry(BONK, { reds: 0, tone: 'red' }),
      entry(BONK, { tone: 'yellow', yellows: 0 }),
      good,
      entry(BONK, { tone: 'unknown' }),
    ]
    expect(parseRecentList(stored)).toEqual([good, entry(BONK, { tone: 'unknown' })])
  })

  it('drops extra fields from stored entries', () => {
    expect(parseRecentList([{ ...entry(USDC), extra: 'x' }])).toEqual([entry(USDC)])
  })

  it('keeps the first (newest) entry for an address stored twice, and at most 20', () => {
    const stored = [entry(USDC, { name: 'newer' }), entry(USDC, { name: 'older' })]
    expect(parseRecentList(stored)).toEqual([entry(USDC, { name: 'newer' })])
    const tooMany = Array.from({ length: 30 }, (_, i) => entry(addressNo(i)))
    expect(parseRecentList(tooMany)).toHaveLength(20)
  })

  it('a store over damaged data shows the good part, and the next add writes a clean list', () => {
    const storage = memoryStorage([{ broken: true }, entry(USDC)])
    const store = createRecentStore(storage)
    expect(store.list()).toEqual([entry(USDC)])
    store.add(entry(BONK))
    expect(storage.value()).toEqual([entry(BONK), entry(USDC)])
  })
})

describe('the app store', () => {
  beforeEach(() => disk.clear())

  it('keeps the list under xray.recent.v1', () => {
    recent.add(entry(USDC))
    expect(disk.get('xray.recent.v1')).toEqual([entry(USDC)])
    recent.clear()
    expect(disk.has('xray.recent.v1')).toBe(false)
  })
})

describe('recentEntryFor', () => {
  it('records the token the report is about, with the verdict counts and tone', () => {
    const report = { address: BONK, token: { name: 'Bonk', symbol: 'BONK' } } as unknown as XrayReport
    const verdict = { reds: 1, tone: 'red', unknowns: 1, yellows: 4 } as unknown as Verdict
    expect(recentEntryFor(report, verdict, new Date('2026-12-09T12:00:00.000Z'))).toEqual({
      address: BONK,
      at: '2026-12-09T12:00:00.000Z',
      name: 'Bonk',
      reds: 1,
      symbol: 'BONK',
      tone: 'red',
      yellows: 4,
    })
  })
})

describe('recentSummary', () => {
  const NOW = new Date('2026-12-09T12:00:00.000Z')
  const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString()
  const window = (buys: number, sells: number) => ({ buyers: buys, buys, sellers: sells, sells })

  /** A listed-looking healthy token: every check comes back OK (the same shape shared's verdict tests start from). */
  function healthy(): XrayReport {
    return {
      address: BONK,
      community: { susReports: 0 },
      fetchedAt: NOW.toISOString(),
      liquidity: {
        oldestPoolCreatedAt: ago(90),
        poolCount: 3,
        topPool: {
          address: 'Pool',
          createdAt: ago(90),
          dex: 'raydium',
          h1: window(100, 80),
          h24: window(1000, 900),
          lockedLiquidityPct: 95,
          reserveUsd: 500_000,
        },
        totalReserveUsd: 600_000,
        tx: { h1: window(100, 80), h24: window(1000, 900) },
      },
      partial: [],
      resolvedFrom: 'token',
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

  const reportWith = (change: (r: XrayReport) => void): XrayReport => {
    const r = healthy()
    change(r)
    return r
  }

  it("shows exactly the result card's headline, from real evaluate() output, for every tone", () => {
    const reports: XrayReport[] = [
      // red: almost no liquidity, plus a yellow that must not change the headline
      reportWith((r) => {
        r.liquidity.totalReserveUsd = 100
        r.community.susReports = 1
      }),
      // yellow: one person reported a pool
      reportWith((r) => (r.community.susReports = 1)),
      // green
      healthy(),
      // unknown: most checks have no data ("Not enough data")
      reportWith((r) => {
        r.security.mintAuthority = null
        r.security.freezeAuthority = null
        r.security.isHoneypot = null
        r.liquidity.totalReserveUsd = null
        r.liquidity.oldestPoolCreatedAt = null
        r.security.top10Pct = null
      }),
    ]
    const verdicts = reports.map((r) => evaluate(r, NOW))
    expect(verdicts.map((v) => v.tone)).toEqual(['red', 'yellow', 'green', 'unknown'])
    reports.forEach((report, i) => {
      const verdict = verdicts[i]!
      expect(recentSummary(recentEntryFor(report, verdict, NOW))).toBe(verdict.headline)
    })
  })

  it('still reads right after the entry has been stored and read back', () => {
    const report = reportWith((r) => (r.liquidity.totalReserveUsd = 100))
    const verdict = evaluate(report, NOW)
    const storage = memoryStorage()
    createRecentStore(storage).add(recentEntryFor(report, verdict, NOW))
    // A fresh store reads what the first one wrote (JSON round trip), like the next launch would.
    const stored = createRecentStore(storage).list()[0]!
    expect(recentSummary(stored)).toBe(verdict.headline)
  })
})

describe('checkedAgo', () => {
  const now = new Date('2026-12-09T12:00:00.000Z')

  it('says how long ago in words', () => {
    expect(checkedAgo('2026-12-09T11:59:30.000Z', now)).toBe('just now')
    expect(checkedAgo('2026-12-09T11:55:00.000Z', now)).toBe('5 minutes ago')
    expect(checkedAgo('2026-12-09T11:00:00.000Z', now)).toBe('1 hour ago')
    expect(checkedAgo('2026-12-06T12:00:00.000Z', now)).toBe('3 days ago')
  })

  it('reads a time slightly in the future (the clock moved) as just now', () => {
    expect(checkedAgo('2026-12-09T12:01:00.000Z', now)).toBe('just now')
  })
})
