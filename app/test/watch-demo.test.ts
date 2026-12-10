import { diffSnapshots, type AlertEvent, type Snapshot } from '@xray/shared'
import { describe, expect, it, vi } from 'vitest'

import type { WatchCheckOutcome } from '@/features/watch/check'
import { checkNowMessage, simulatedMessage, simulateLiquidityDrop } from '@/features/watch/demo'
import { createWatchStore, type WatchEntry, type WatchStorage } from '@/features/watch/store'

vi.mock('@/lib/storage', () => ({
  STORAGE_KEYS: { onboarded: 'xray.onboarded.v1', recent: 'xray.recent.v1', watch: 'xray.watch.v1' },
  readJson: () => undefined,
  removeKey: () => undefined,
  writeJson: () => undefined,
}))
vi.mock('@/features/watch/notify', () => ({ notifyAlert: vi.fn() }))

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

const last = (address: string, totalReserveUsd: number | null): Snapshot => ({
  address,
  at: '2026-12-09T10:00:00.000Z',
  priceUsd: 1,
  reds: 0,
  symbol: 'TKN',
  totalReserveUsd,
})

const entry = (address: string, totalReserveUsd: number | null): WatchEntry => ({
  addedAt: '2026-12-09T10:00:00.000Z',
  address,
  last: last(address, totalReserveUsd),
  name: 'Token',
  symbol: 'TKN',
})

function storeWith(entries: WatchEntry[]) {
  let value: unknown
  const storage: WatchStorage = {
    read: () => value,
    remove: () => (value = undefined),
    write: (e) => (value = JSON.parse(JSON.stringify(e))),
  }
  const store = createWatchStore(storage)
  entries.forEach((e) => store.add(e))
  return store
}

describe('simulateLiquidityDrop', () => {
  it('triples every stored liquidity figure, skips unknown ones, and touches nothing else', () => {
    const store = storeWith([entry(USDC, 200_000), entry(BONK, null)])
    expect(simulateLiquidityDrop(store)).toBe(1)
    const byAddress = new Map(store.list().map((e) => [e.address, e]))
    expect(byAddress.get(USDC)).toEqual(entry(USDC, 600_000))
    expect(byAddress.get(BONK)).toEqual(entry(BONK, null))
  })

  it('makes the next check with unchanged liquidity a real liquidity alert', () => {
    const store = storeWith([entry(USDC, 200_000)])
    simulateLiquidityDrop(store)
    const event = diffSnapshots(store.list()[0]!.last!, last(USDC, 200_000))
    expect(event?.kind).toBe('liquidity_drop')
    expect(event?.title).toBe('TKN: liquidity fell 67%')
  })

  it('skips a token still waiting for its first full check: it has no last check to change', () => {
    const store = storeWith([{ ...entry(USDC, 100), last: null }, entry(BONK, 200)])
    expect(simulateLiquidityDrop(store)).toBe(1)
    expect(store.list().map((e) => e.last?.totalReserveUsd ?? null)).toEqual([600, null])
  })

  it('does nothing on an empty list', () => {
    expect(simulateLiquidityDrop(storeWith([]))).toBe(0)
  })
})

describe('simulatedMessage', () => {
  it('says what happened and what to do next', () => {
    expect(simulatedMessage(1, 1)).toBe('Done for 1 token. Tap Check now to get the alert.')
    expect(simulatedMessage(3, 4)).toBe('Done for 3 tokens. Tap Check now to get the alert.')
    expect(simulatedMessage(0, 2)).toBe('None of your tokens has a liquidity figure to change.')
    expect(simulatedMessage(0, 0)).toBe('Watch a token first.')
  })
})

describe('checkNowMessage', () => {
  const alert = (address: string): AlertEvent => ({ address, body: 'b', kind: 'liquidity_drop', title: 't' })
  /** With notifications allowed, so every alert counted was shown. */
  const granted = (outcome: WatchCheckOutcome) => checkNowMessage(outcome, 'granted')

  it('M5: says notifications are off instead of counting alerts nobody saw', () => {
    const one: WatchCheckOutcome = { checked: 3, events: [alert(USDC)], kind: 'checked', watched: 3 }
    const two: WatchCheckOutcome = { checked: 2, events: [alert(USDC), alert(BONK)], kind: 'checked', watched: 3 }
    for (const permission of ['denied', 'undetermined'] as const) {
      expect(checkNowMessage(one, permission)).toBe("Checked 3 tokens. Notifications are off, so 1 alert wasn't shown.")
      expect(checkNowMessage(two, permission)).toBe(
        "Checked 2 of 3 tokens. Notifications are off, so 2 alerts weren't shown.",
      )
    }
  })

  it('M5: with no alert to show, notifications being off changes nothing', () => {
    expect(checkNowMessage({ checked: 1, events: [], kind: 'checked', watched: 1 }, 'denied')).toBe(
      'Checked 1 token. Nothing changed enough to alert.',
    )
  })

  it("counts alerts as sent when the permission couldn't be read", () => {
    expect(checkNowMessage({ checked: 1, events: [alert(USDC)], kind: 'checked', watched: 1 }, null)).toBe(
      'Checked 1 token. 1 alert.',
    )
  })

  it('counts the tokens checked and the alerts sent', () => {
    expect(granted({ checked: 3, events: [alert(USDC)], kind: 'checked', watched: 3 })).toBe(
      'Checked 3 tokens. 1 alert.',
    )
    expect(granted({ checked: 2, events: [alert(USDC), alert(BONK)], kind: 'checked', watched: 2 })).toBe(
      'Checked 2 tokens. 2 alerts.',
    )
    expect(granted({ checked: 1, events: [], kind: 'checked', watched: 1 })).toBe(
      'Checked 1 token. Nothing changed enough to alert.',
    )
  })

  it('says when some tokens could not be checked', () => {
    expect(granted({ checked: 2, events: [], kind: 'checked', watched: 3 })).toBe(
      'Checked 2 of 3 tokens. Nothing changed enough to alert.',
    )
    expect(granted({ checked: 0, events: [], kind: 'checked', watched: 3 })).toBe(
      "Couldn't get fresh data for your tokens. Try again in a minute.",
    )
  })

  it('says why a check could not run', () => {
    expect(granted({ kind: 'failed', reason: 'offline', watched: 2 })).toBe("Couldn't check. You seem to be offline.")
    expect(granted({ kind: 'failed', reason: 'rate_limited', watched: 2 })).toBe(
      "Couldn't check. Too many checks just now, so try again in a minute.",
    )
    expect(granted({ kind: 'failed', reason: 'upstream', watched: 2 })).toBe(
      "Couldn't check right now. Try again in a minute.",
    )
    expect(granted({ kind: 'empty' })).toBe("You're not watching any tokens yet.")
  })
})
