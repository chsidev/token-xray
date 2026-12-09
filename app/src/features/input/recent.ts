import { formatAge, isSolanaAddress, plural, type Status, type Verdict, type XrayReport } from '@xray/shared'
import { useSyncExternalStore } from 'react'

import { readJson, removeKey, STORAGE_KEYS, writeJson } from '@/lib/storage'

/** One token the person X-rayed, as it looked when its report came in. */
export type RecentEntry = {
  address: string
  symbol: string
  name: string
  reds: number
  yellows: number
  /** The verdict's tone, so the chip on Home matches the result card. */
  tone: Status
  /** When the report came in (ISO 8601). */
  at: string
}

export const MAX_RECENT = 20

/** Where the list lives. MMKV in the app; an in-memory stand-in in tests. */
export type RecentStorage = {
  read: () => unknown
  write: (entries: readonly RecentEntry[]) => void
  remove: () => void
}

export type RecentStore = {
  /** Puts the entry on top. Checking the same address again moves it up and updates it. */
  add: (entry: RecentEntry) => void
  /** Newest first, at most 20. The same array until the list changes. */
  list: () => readonly RecentEntry[]
  clear: () => void
  subscribe: (listener: () => void) => () => void
}

const TONES: readonly Status[] = ['red', 'yellow', 'green', 'unknown']

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0

/** A well-formed entry, or null. Data on disk may be from an older build or damaged, so nothing is taken on trust. */
export function parseRecentEntry(raw: unknown): RecentEntry | null {
  if (typeof raw !== 'object' || raw === null) {
    return null
  }
  if (!('address' in raw) || typeof raw.address !== 'string' || !isSolanaAddress(raw.address)) {
    return null
  }
  if (!('symbol' in raw) || typeof raw.symbol !== 'string' || !('name' in raw) || typeof raw.name !== 'string') {
    return null
  }
  if (!('reds' in raw) || !isCount(raw.reds) || !('yellows' in raw) || !isCount(raw.yellows)) {
    return null
  }
  const tone = 'tone' in raw ? TONES.find((t) => t === raw.tone) : undefined
  // The chip says the count for its tone, so a red entry with no red flags can't be shown truthfully.
  if (tone === undefined || (tone === 'red' && raw.reds === 0) || (tone === 'yellow' && raw.yellows === 0)) {
    return null
  }
  if (!('at' in raw) || typeof raw.at !== 'string' || Number.isNaN(Date.parse(raw.at))) {
    return null
  }
  return {
    address: raw.address,
    at: raw.at,
    name: raw.name,
    reds: raw.reds,
    symbol: raw.symbol,
    tone,
    yellows: raw.yellows,
  }
}

/** The stored list, cleaned: malformed entries dropped, one entry per address (the newest), at most 20. */
export function parseRecentList(raw: unknown): RecentEntry[] {
  if (!Array.isArray(raw)) {
    return []
  }
  const seen = new Set<string>()
  const entries: RecentEntry[] = []
  for (const item of raw) {
    const entry = parseRecentEntry(item)
    if (entry === null || seen.has(entry.address)) {
      continue
    }
    seen.add(entry.address)
    entries.push(entry)
    if (entries.length === MAX_RECENT) {
      break
    }
  }
  return entries
}

export function createRecentStore(storage: RecentStorage): RecentStore {
  let cache: readonly RecentEntry[] | null = null
  const listeners = new Set<() => void>()

  const list = () => {
    cache ??= parseRecentList(storage.read())
    return cache
  }

  const save = (next: readonly RecentEntry[]) => {
    cache = next
    if (next.length === 0) {
      storage.remove()
    } else {
      storage.write(next)
    }
    listeners.forEach((listener) => listener())
  }

  return {
    add: (entry) => {
      const clean = parseRecentEntry(entry)
      if (clean === null) {
        return
      }
      save([clean, ...list().filter((e) => e.address !== clean.address)].slice(0, MAX_RECENT))
    },
    clear: () => save([]),
    list,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

/** The app's recent checks, kept in MMKV under `xray.recent.v1`. */
export const recent = createRecentStore({
  read: () => readJson(STORAGE_KEYS.recent),
  remove: () => removeKey(STORAGE_KEYS.recent),
  write: (entries) => writeJson(STORAGE_KEYS.recent, entries),
})

/** The recent checks, newest first; re-renders when the list changes. */
export function useRecentChecks(): readonly RecentEntry[] {
  return useSyncExternalStore(recent.subscribe, recent.list)
}

/** The entry for a report that just rendered. Keyed by the token the report is about, not the link that led there. */
export function recentEntryFor(report: XrayReport, verdict: Verdict, now: Date): RecentEntry {
  return {
    address: report.address,
    at: now.toISOString(),
    name: report.token.name,
    reds: verdict.reds,
    symbol: report.token.symbol,
    tone: verdict.tone,
    yellows: verdict.yellows,
  }
}

/** The verdict's headline, rebuilt from the counts: "2 red flags", "1 thing to watch", "No red flags found". */
export function recentSummary(entry: Pick<RecentEntry, 'reds' | 'tone' | 'yellows'>): string {
  switch (entry.tone) {
    case 'red':
      return plural(entry.reds, 'red flag')
    case 'yellow':
      return plural(entry.yellows, 'thing to watch', 'things to watch')
    case 'green':
      return 'No red flags found'
    case 'unknown':
      return 'Not enough data'
  }
}

/** "just now", "5 minutes ago", "3 days ago". A time a little in the future (clock change) reads as just now. */
export function checkedAgo(at: string, now: Date): string {
  const age = formatAge(at, now)
  return age === 'just now' || age === '—' ? 'just now' : `${age} ago`
}
