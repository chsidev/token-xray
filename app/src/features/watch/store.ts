import { isSolanaAddress, type Snapshot, type Verdict, type XrayReport } from '@xray/shared'
import { useCallback, useSyncExternalStore } from 'react'

import { ellipsify } from '@/features/wallet/util/ellipsify'
import { readJson, removeKey, STORAGE_KEYS, writeJson } from '@/lib/storage'

/** A token the person follows, and how it looked at the last check: the baseline the next check is compared with. */
export type WatchEntry = {
  address: string
  symbol: string
  name: string
  /** When Watch was tapped (ISO 8601). */
  addedAt: string
  /**
   * How it looked at the last full check, or null until the first one: a report missing its token info or pools
   * can't count every red flag, so Watch seeds no baseline from it (R102).
   */
  last: Snapshot | null
}

/** One snapshots request covers the whole list (the Worker takes up to 10 addresses). */
export const MAX_WATCHED = 10

export const WATCH_FULL_MESSAGE = `You can watch up to ${MAX_WATCHED} tokens.`

/**
 * What `add` did:
 *  - added:   it is on the list now
 *  - already: it was on the list; its baseline is kept as it was
 *  - full:    the list holds MAX_WATCHED tokens already
 *  - invalid: the entry was not well formed and was not stored
 */
export type AddOutcome = 'added' | 'already' | 'full' | 'invalid'

/** Where the list lives. MMKV in the app (and in the background task); an in-memory stand-in in tests. */
export type WatchStorage = {
  read: () => unknown
  write: (entries: readonly WatchEntry[]) => void
  remove: () => void
}

export type WatchStore = {
  add: (entry: WatchEntry) => AddOutcome
  remove: (address: string) => void
  /** Newest first, at most 10. The same array until the list changes. */
  list: () => readonly WatchEntry[]
  has: (address: string) => boolean
  /** Makes each snapshot the new baseline of the watched token it is about. Others are ignored. */
  record: (snapshots: readonly Snapshot[]) => void
  subscribe: (listener: () => void) => () => void
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0

/** A dollar figure: a finite number, not negative, or null when the Worker had none. */
const isUsdOrNull = (value: unknown): value is number | null =>
  value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0)

const isTime = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value))

/** A well-formed snapshot, or null. Used on stored data and on what the Worker sends back. */
export function parseSnapshot(raw: unknown): Snapshot | null {
  if (typeof raw !== 'object' || raw === null) {
    return null
  }
  if (!('address' in raw) || typeof raw.address !== 'string' || !isSolanaAddress(raw.address)) {
    return null
  }
  if (!('symbol' in raw) || typeof raw.symbol !== 'string') {
    return null
  }
  if (!('priceUsd' in raw) || !isUsdOrNull(raw.priceUsd)) {
    return null
  }
  if (!('totalReserveUsd' in raw) || !isUsdOrNull(raw.totalReserveUsd)) {
    return null
  }
  if (!('reds' in raw) || !isCount(raw.reds) || !('at' in raw) || !isTime(raw.at)) {
    return null
  }
  return {
    address: raw.address,
    at: raw.at,
    priceUsd: raw.priceUsd,
    reds: raw.reds,
    symbol: raw.symbol,
    totalReserveUsd: raw.totalReserveUsd,
  }
}

/** A well-formed entry, or null. Data on disk may be from an older build or damaged, so nothing is taken on trust. */
export function parseWatchEntry(raw: unknown): WatchEntry | null {
  if (typeof raw !== 'object' || raw === null) {
    return null
  }
  if (!('address' in raw) || typeof raw.address !== 'string' || !isSolanaAddress(raw.address)) {
    return null
  }
  if (!('symbol' in raw) || typeof raw.symbol !== 'string' || !('name' in raw) || typeof raw.name !== 'string') {
    return null
  }
  if (!('addedAt' in raw) || !isTime(raw.addedAt)) {
    return null
  }
  if (!('last' in raw)) {
    return null
  }
  // Null is a token waiting for its first full check. Anything else has to be a snapshot of this same token, or the
  // next check compares two different coins.
  const last = raw.last === null ? null : parseSnapshot(raw.last)
  if (raw.last !== null && (last === null || last.address !== raw.address)) {
    return null
  }
  return { addedAt: raw.addedAt, address: raw.address, last, name: raw.name, symbol: raw.symbol }
}

/** The stored list, cleaned: malformed entries dropped, one entry per address (the first), at most 10. */
export function parseWatchList(raw: unknown): WatchEntry[] {
  if (!Array.isArray(raw)) {
    return []
  }
  const seen = new Set<string>()
  const entries: WatchEntry[] = []
  for (const item of raw) {
    const entry = parseWatchEntry(item)
    if (entry === null || seen.has(entry.address)) {
      continue
    }
    seen.add(entry.address)
    entries.push(entry)
    if (entries.length === MAX_WATCHED) {
      break
    }
  }
  return entries
}

export function createWatchStore(storage: WatchStorage): WatchStore {
  let cache: readonly WatchEntry[] | null = null
  const listeners = new Set<() => void>()

  const list = () => {
    cache ??= parseWatchList(storage.read())
    return cache
  }

  const save = (next: readonly WatchEntry[]) => {
    cache = next
    if (next.length === 0) {
      storage.remove()
    } else {
      storage.write(next)
    }
    listeners.forEach((listener) => listener())
  }

  const has = (address: string) => list().some((e) => e.address === address)

  return {
    add: (entry) => {
      const clean = parseWatchEntry(entry)
      if (clean === null) {
        return 'invalid'
      }
      if (has(clean.address)) {
        return 'already'
      }
      if (list().length >= MAX_WATCHED) {
        return 'full'
      }
      save([clean, ...list()])
      return 'added'
    },
    has,
    list,
    record: (snapshots) => {
      const fresh = new Map<string, Snapshot>()
      for (const raw of snapshots) {
        const snapshot = parseSnapshot(raw)
        if (snapshot !== null && has(snapshot.address)) {
          fresh.set(snapshot.address, snapshot)
        }
      }
      if (fresh.size > 0) {
        save(list().map((e) => ({ ...e, last: fresh.get(e.address) ?? e.last })))
      }
    },
    remove: (address) => {
      if (has(address)) {
        save(list().filter((e) => e.address !== address))
      }
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

/** The app's watchlist, kept in MMKV under `xray.watch.v1`, so the background task reads the same list. */
export const watch = createWatchStore({
  read: () => readJson(STORAGE_KEYS.watch),
  remove: () => removeKey(STORAGE_KEYS.watch),
  write: (entries) => writeJson(STORAGE_KEYS.watch, entries),
})

/** The watched tokens, newest first; re-renders when the list or a baseline changes. */
export function useWatchlist(): readonly WatchEntry[] {
  return useSyncExternalStore(watch.subscribe, watch.list)
}

/** Whether this token is on the watchlist; re-renders when that changes. */
export function useIsWatched(address: string): boolean {
  const isWatched = useCallback(() => watch.has(address), [address])
  return useSyncExternalStore(watch.subscribe, isWatched)
}

/** Report sections whose failure leaves red-flag checks unknown; the Worker leaves such a token out of snapshots. */
const RED_FLAG_SECTIONS: readonly string[] = ['info', 'pools']

/**
 * The entry for the report on screen (R67). Its baseline is built from that report, with no extra request: the
 * Worker's snapshots use the same evaluate() and reserve total, so the first check does not alert on its own.
 * A report missing its token info or pools would undercount red flags, so it seeds no baseline: the first full
 * check sets one, without an alert (R102).
 */
export function watchEntryFor(report: XrayReport, verdict: Pick<Verdict, 'reds'>, now: Date): WatchEntry {
  const at = now.toISOString()
  const complete = !report.partial.some((section) => RED_FLAG_SECTIONS.includes(section))
  return {
    addedAt: at,
    address: report.address,
    last: complete
      ? {
          address: report.address,
          at,
          priceUsd: report.token.priceUsd,
          reds: verdict.reds,
          symbol: report.token.symbol,
          totalReserveUsd: report.liquidity.totalReserveUsd,
        }
      : null,
    name: report.token.name,
    symbol: report.token.symbol,
  }
}

/** What to call a token in copy: its symbol, or its short address when it has none. */
export function tokenLabel(token: Pick<WatchEntry, 'address' | 'symbol'>): string {
  return token.symbol.trim() || ellipsify(token.address, 4)
}
