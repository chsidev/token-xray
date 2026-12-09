import { createMMKV } from 'react-native-mmkv'

/**
 * Every key the app persists. Versioned so a later shape change can migrate instead of misreading old data.
 *  - recent:      recent checks (Task 7)
 *  - watch:       watched tokens and their last snapshot (Task 8)
 *  - alertsAsked: the app has asked Android for permission to show watch alerts (Task 8)
 *  - onboarded:   onboarding was shown (Task 10)
 */
export const STORAGE_KEYS = {
  alertsAsked: 'xray.alerts-asked.v1',
  onboarded: 'xray.onboarded.v1',
  recent: 'xray.recent.v1',
  watch: 'xray.watch.v1',
} as const

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS]

// MMKV is synchronous and works in headless background JS, which the watchlist task needs.
const mmkv = createMMKV({ id: 'token-xray' })

/**
 * Reads a JSON value. Missing or unreadable data returns undefined, so callers fall back to a default. The result
 * is `unknown` on purpose: data on disk may be from an older build or damaged, so each reader checks its shape.
 */
export function readJson(key: StorageKey): unknown {
  const raw = mmkv.getString(key)
  if (raw === undefined) {
    return undefined
  }
  try {
    return JSON.parse(raw) as unknown
  } catch {
    if (__DEV__) {
      console.warn(`storage: ignoring unreadable JSON under ${key}`)
    }
    return undefined
  }
}

export function writeJson(key: StorageKey, value: unknown): void {
  mmkv.set(key, JSON.stringify(value))
}

export function removeKey(key: StorageKey): void {
  mmkv.remove(key)
}
