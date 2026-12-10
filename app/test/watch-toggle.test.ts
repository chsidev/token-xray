import type { Verdict, XrayReport } from '@xray/shared'
import { describe, expect, it, vi } from 'vitest'

import type { AlertPermission } from '@/features/watch/alert-permission'
import { createWatchStore, MAX_WATCHED, WATCH_FULL_MESSAGE, type WatchStorage } from '@/features/watch/store'
import { createWatchToggle } from '@/features/watch/watch-toggle'

vi.mock('@/lib/storage', () => ({
  STORAGE_KEYS: { onboarded: 'xray.onboarded.v1', recent: 'xray.recent.v1', watch: 'xray.watch.v1' },
  readJson: () => undefined,
  removeKey: () => undefined,
  writeJson: () => undefined,
}))

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const NOW = new Date('2026-12-10T12:00:00.000Z')
const WATCHING = "Watching BONK. We'll alert you if its liquidity or price falls sharply, or a new red flag appears."

const report = (address = BONK, symbol = 'BONK') =>
  ({
    address,
    liquidity: { totalReserveUsd: 1_000_000 },
    partial: [],
    token: { name: 'Bonk', priceUsd: 0.00002, symbol },
  }) as unknown as XrayReport
const verdict = { reds: 0 } as Verdict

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

/** A toggle over an in-memory list, with the permission prompt held open until `answer` is called. */
function setup() {
  const store = createWatchStore(memoryStorage())
  const toasts: string[] = []
  let answer: (permission: AlertPermission) => void = () => undefined
  const askForAlerts = vi.fn(
    () =>
      new Promise<AlertPermission>((resolve) => {
        answer = resolve
      }),
  )
  const toggle = createWatchToggle({ askForAlerts, now: () => NOW, store, toast: (m) => toasts.push(m) })
  return { answer: (p: AlertPermission) => answer(p), askForAlerts, store, toasts, toggle }
}

describe('Watch (M4: a second tap while the first is still adding)', () => {
  it('ignores a double tap made before the permission prompt is answered, and the token stays watched', async () => {
    const { answer, askForAlerts, store, toasts, toggle } = setup()
    const first = toggle(report(), verdict)
    await toggle(report(), verdict) // the second tap, before Android's prompt is up
    expect(store.has(BONK)).toBe(true)
    expect(toasts).toEqual([])
    answer('granted')
    await first
    expect(store.has(BONK)).toBe(true)
    expect(toasts).toEqual([WATCHING])
    expect(askForAlerts).toHaveBeenCalledTimes(1)
  })

  it('says nothing about watching when the token was taken off the list while the prompt was up', async () => {
    const { answer, store, toasts, toggle } = setup()
    const first = toggle(report(), verdict)
    store.remove(BONK) // from the Watchlist tab, say
    answer('granted')
    await first
    expect(store.has(BONK)).toBe(false)
    expect(toasts).toEqual([])
  })

  it('takes taps again once the flow has finished: the next tap stops watching', async () => {
    const { answer, store, toasts, toggle } = setup()
    const first = toggle(report(), verdict)
    answer('denied')
    await first
    await toggle(report(), verdict)
    expect(store.has(BONK)).toBe(false)
    expect(toasts).toEqual(['Watching BONK. Turn on notifications to get alerts.', 'Stopped watching BONK.'])
  })

  it('still lets the person watch another token while one prompt is pending', async () => {
    const other = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
    const { store, toggle } = setup()
    void toggle(report(), verdict)
    void toggle(report(other, 'USDC'), verdict)
    expect(store.has(BONK) && store.has(other)).toBe(true)
  })

  it('says the list is full and asks for nothing when it is', async () => {
    const { askForAlerts, store, toasts, toggle } = setup()
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefgh'
    for (let i = 0; i < MAX_WATCHED; i++) {
      store.add(createEntry(`${'1'.repeat(28)}${alphabet[i]}AAA`))
    }
    await toggle(report(), verdict)
    expect(toasts).toEqual([WATCH_FULL_MESSAGE])
    expect(askForAlerts).not.toHaveBeenCalled()
  })
})

function createEntry(address: string) {
  const at = NOW.toISOString()
  return {
    addedAt: at,
    address,
    last: { address, at, priceUsd: 1, reds: 0, symbol: 'TKN', totalReserveUsd: 1 },
    name: 'Token',
    symbol: 'TKN',
  }
}
