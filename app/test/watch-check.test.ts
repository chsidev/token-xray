import type { AlertEvent, Snapshot } from '@xray/shared'
import { describe, expect, it, vi } from 'vitest'

import { ApiClientError } from '@/api/errors'
import { checkWatchlist, runWatchCheck, type WatchCheckDeps } from '@/features/watch/check'
import { createWatchStore, type WatchEntry, type WatchStorage } from '@/features/watch/store'

// The real defaults reach native modules (MMKV, expo-notifications); every test here passes its own deps.
vi.mock('@/lib/storage', () => ({
  STORAGE_KEYS: { onboarded: 'xray.onboarded.v1', recent: 'xray.recent.v1', watch: 'xray.watch.v1' },
  readJson: () => undefined,
  removeKey: () => undefined,
  writeJson: () => undefined,
}))
vi.mock('@/features/watch/notify', () => ({ notifyAlert: vi.fn() }))

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'

const ADDED = '2026-12-09T10:00:00.000Z'
const CHECKED = new Date('2026-12-09T10:20:00.000Z')

const snapshot = (address: string, symbol: string, overrides: Partial<Snapshot> = {}): Snapshot => ({
  address,
  at: ADDED,
  priceUsd: 1,
  reds: 0,
  symbol,
  totalReserveUsd: 1_000_000,
  ...overrides,
})

const entry = (address: string, symbol: string, last: Partial<Snapshot> = {}): WatchEntry => ({
  addedAt: ADDED,
  address,
  last: snapshot(address, symbol, last),
  name: symbol,
  symbol,
})

function memoryStorage(): WatchStorage {
  let value: unknown
  return {
    read: () => value,
    remove: () => {
      value = undefined
    },
    write: (entries) => {
      value = JSON.parse(JSON.stringify(entries))
    },
  }
}

/** A store holding the given entries (newest first, as listed) and test doubles for everything else. */
function setup(entries: WatchEntry[], answer: Snapshot[] | Error = []) {
  const store = createWatchStore(memoryStorage())
  for (const e of [...entries].reverse()) {
    store.add(e)
  }
  const sent: AlertEvent[] = []
  const deps: WatchCheckDeps = {
    fetchSnapshots: vi.fn(async () => {
      if (answer instanceof Error) {
        throw answer
      }
      return answer
    }),
    notify: vi.fn(async (event: AlertEvent) => {
      sent.push(event)
    }),
    now: () => CHECKED,
    store,
  }
  return { deps, sent, store }
}

describe('runWatchCheck', () => {
  it('does nothing when nothing is watched: no request, no alerts', async () => {
    const { deps } = setup([])
    expect(await runWatchCheck(deps)).toEqual([])
    expect(deps.fetchSnapshots).not.toHaveBeenCalled()
  })

  it('asks for every watched address in one request', async () => {
    const { deps } = setup([entry(USDC, 'USDC'), entry(BONK, 'BONK')])
    await runWatchCheck(deps)
    expect(deps.fetchSnapshots).toHaveBeenCalledTimes(1)
    expect(deps.fetchSnapshots).toHaveBeenCalledWith([USDC, BONK])
  })

  it('diffs each token against its stored snapshot and sends one notification per event', async () => {
    const { deps, sent } = setup(
      [entry(USDC, 'USDC'), entry(BONK, 'BONK', { reds: 1 }), entry(WIF, 'WIF', { priceUsd: 2 })],
      [
        snapshot(USDC, 'USDC'), // unchanged: no alert
        snapshot(BONK, 'BONK', { reds: 3, totalReserveUsd: 100_000 }), // liquidity fell 90% (and new flags)
        snapshot(WIF, 'WIF', { priceUsd: 1 }), // price fell 50%
      ],
    )
    const events = await runWatchCheck(deps)
    expect(events.map((e) => [e.address, e.kind])).toEqual([
      [BONK, 'liquidity_drop'],
      [WIF, 'price_drop'],
    ])
    expect(events[0]!.title).toBe('BONK: liquidity fell 90%')
    expect(sent).toEqual(events)
  })

  it('stores each returned snapshot as the new baseline, stamped with when this phone checked', async () => {
    const fresh = snapshot(BONK, 'BONK', { at: '2026-12-09T10:19:58.000Z', priceUsd: 0.9, reds: 2 })
    const { deps, store } = setup([entry(BONK, 'BONK')], [fresh])
    await runWatchCheck(deps)
    expect(store.list()[0]!.last).toEqual({ ...fresh, at: CHECKED.toISOString() })
  })

  it('a second check compares with the first check, not with the day the token was added', async () => {
    const { deps, store } = setup([entry(BONK, 'BONK')], [snapshot(BONK, 'BONK', { totalReserveUsd: 100_000 })])
    expect(await runWatchCheck(deps)).toHaveLength(1)
    // Same answer again: liquidity has not moved since the last check.
    expect(await runWatchCheck(deps)).toEqual([])
    expect(store.list()[0]!.last!.totalReserveUsd).toBe(100_000)
  })

  it('a token missing from the answer keeps its previous snapshot and sends nothing (R17)', async () => {
    const { deps, sent, store } = setup(
      [entry(USDC, 'USDC'), entry(BONK, 'BONK')],
      [snapshot(USDC, 'USDC', { totalReserveUsd: 10 })],
    )
    const before = store.list().find((e) => e.address === BONK)
    const events = await runWatchCheck(deps)
    expect(events.map((e) => e.address)).toEqual([USDC])
    expect(sent.map((e) => e.address)).toEqual([USDC])
    expect(store.list().find((e) => e.address === BONK)).toEqual(before)
  })

  it('R102: a skipped snapshot never drops the row, never counts as a removal, and keeps the baseline', async () => {
    const { deps, sent, store } = setup([entry(USDC, 'USDC'), entry(BONK, 'BONK', { reds: 2 })], [])
    const before = store.list()
    expect(await checkWatchlist(deps)).toEqual({ checked: 0, events: [], kind: 'checked', watched: 2 })
    expect(store.list()).toEqual(before)
    expect(store.has(USDC) && store.has(BONK)).toBe(true)
    expect(sent).toEqual([])
  })

  it('R102: the first full check sets the baseline of a token watched from a partial report, with no alert', async () => {
    const waiting: WatchEntry = { ...entry(BONK, 'BONK'), last: null }
    const first = snapshot(BONK, 'BONK', { reds: 4, totalReserveUsd: 10 })
    const { deps, sent, store } = setup([waiting, entry(USDC, 'USDC')], [first, snapshot(USDC, 'USDC')])
    expect(await checkWatchlist(deps)).toEqual({ checked: 2, events: [], kind: 'checked', watched: 2 })
    expect(sent).toEqual([])
    expect(store.list()[0]!.last).toEqual({ ...first, at: CHECKED.toISOString() })
  })

  it('R102: a token still waiting for its baseline stays waiting while its snapshot keeps being skipped', async () => {
    const waiting: WatchEntry = { ...entry(BONK, 'BONK'), last: null }
    const { deps, sent, store } = setup([waiting], [])
    await checkWatchlist(deps)
    expect(store.list()).toEqual([waiting])
    expect(sent).toEqual([])
  })

  it('treats a malformed or unasked-for snapshot in the answer as missing', async () => {
    const { deps, sent, store } = setup(
      [entry(BONK, 'BONK')],
      [{ ...snapshot(BONK, 'BONK'), reds: 'many' } as unknown as Snapshot, snapshot(WIF, 'WIF', { reds: 9 })],
    )
    const before = store.list()
    expect(await runWatchCheck(deps)).toEqual([])
    expect(sent).toEqual([])
    expect(store.list()).toBe(before)
  })

  it('on a network or API failure returns [] and leaves stored data untouched', async () => {
    for (const failure of [new ApiClientError('offline'), new ApiClientError('rate_limited'), new Error('boom')]) {
      const { deps, sent, store } = setup([entry(USDC, 'USDC'), entry(BONK, 'BONK')], failure)
      const before = store.list()
      expect(await runWatchCheck(deps)).toEqual([])
      expect(store.list()).toBe(before)
      expect(sent).toEqual([])
    }
  })

  it('keeps sending the other alerts when one notification fails, and still stores every snapshot', async () => {
    const { deps, store } = setup(
      [entry(USDC, 'USDC'), entry(BONK, 'BONK')],
      [snapshot(USDC, 'USDC', { totalReserveUsd: 1 }), snapshot(BONK, 'BONK', { totalReserveUsd: 1 })],
    )
    const notify = vi.fn(async (event: AlertEvent) => {
      if (event.address === USDC) {
        throw new Error('notifications are off')
      }
    })
    const events = await runWatchCheck({ ...deps, notify })
    expect(events).toHaveLength(2)
    expect(notify).toHaveBeenCalledTimes(2)
    expect(store.list().map((e) => e.last!.totalReserveUsd)).toEqual([1, 1])
  })

  it('does not bring back a token removed while the check was running', async () => {
    const { deps, store } = setup([entry(USDC, 'USDC'), entry(BONK, 'BONK')])
    let answer: (snapshots: Snapshot[]) => void = () => undefined
    const fetchSnapshots = vi.fn(() => new Promise<Snapshot[]>((resolve) => (answer = resolve)))
    const run = runWatchCheck({ ...deps, fetchSnapshots })
    store.remove(BONK)
    answer([snapshot(USDC, 'USDC'), snapshot(BONK, 'BONK')])
    await run
    expect(store.list().map((e) => e.address)).toEqual([USDC])
  })

  it('runs one check at a time: a call made while one is running joins it', async () => {
    const { deps } = setup([entry(BONK, 'BONK')])
    let answer: (snapshots: Snapshot[]) => void = () => undefined
    const fetchSnapshots = vi.fn(() => new Promise<Snapshot[]>((resolve) => (answer = resolve)))
    const first = runWatchCheck({ ...deps, fetchSnapshots })
    const second = runWatchCheck({ ...deps, fetchSnapshots })
    answer([snapshot(BONK, 'BONK', { totalReserveUsd: 1 })])
    const [a, b] = await Promise.all([first, second])
    expect(fetchSnapshots).toHaveBeenCalledTimes(1)
    expect(deps.notify).toHaveBeenCalledTimes(1)
    expect(a).toEqual(b)
    expect(a).toHaveLength(1)
  })

  it('starts a fresh check once the previous one has finished, even after a failure', async () => {
    const { deps } = setup([entry(BONK, 'BONK')], new ApiClientError('offline'))
    await runWatchCheck(deps)
    await runWatchCheck(deps)
    expect(deps.fetchSnapshots).toHaveBeenCalledTimes(2)
  })
})

describe('checkWatchlist (the same run, with the counts the toast and the background task need)', () => {
  it('reports an empty list', async () => {
    const { deps } = setup([])
    expect(await checkWatchlist(deps)).toEqual({ kind: 'empty' })
  })

  it('reports how many tokens came back out of how many are watched, and the alerts', async () => {
    const { deps } = setup(
      [entry(USDC, 'USDC'), entry(BONK, 'BONK'), entry(WIF, 'WIF')],
      [snapshot(USDC, 'USDC'), snapshot(BONK, 'BONK', { totalReserveUsd: 1 })],
    )
    const outcome = await checkWatchlist(deps)
    expect(outcome).toMatchObject({ checked: 2, kind: 'checked', watched: 3 })
    expect(outcome.kind === 'checked' && outcome.events.map((e) => e.address)).toEqual([BONK])
  })

  it('reports a failure with its kind, so the toast can say offline', async () => {
    expect(await checkWatchlist(setup([entry(BONK, 'BONK')], new ApiClientError('offline')).deps)).toEqual({
      kind: 'failed',
      reason: 'offline',
      watched: 1,
    })
    expect(await checkWatchlist(setup([entry(BONK, 'BONK')], new Error('boom')).deps)).toEqual({
      kind: 'failed',
      reason: 'upstream',
      watched: 1,
    })
  })
})
