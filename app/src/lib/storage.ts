import { createMMKV } from 'react-native-mmkv'

/**
 * Every key the app persists. Versioned so a later shape change can migrate instead of misreading old data.
 *  - recent:    recent checks (Task 7)
 *  - watch:     watched tokens and their last snapshot (Task 8)
 *  - onboarded: onboarding was shown (Task 10)
 */
export const STORAGE_KEYS = {
  onboarded: 'xray.onboarded.v1',
  recent: 'xray.recent.v1',
  watch: 'xray.watch.v1',
} as const

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS]

// MMKV is synchronous and works in headless background JS, which the watchlist task needs.
const mmkv = createMMKV({ id: 'token-xray' })

/** Reads a JSON value. Missing or unreadable data returns undefined, so callers fall back to a default. */
export function readJson<T>(key: StorageKey): T | undefined {
  const raw = mmkv.getString(key)
  if (raw === undefined) {
    return undefined
  }
  try {
    return JSON.parse(raw) as T
  } catch {
    if (__DEV__) {
      console.warn(`storage: ignoring unreadable JSON under ${key}`)
    }
    return undefined
  }
}

export function writeJson<T>(key: StorageKey, value: T): void {
  mmkv.set(key, JSON.stringify(value))
}

export function removeKey(key: StorageKey): void {
  mmkv.remove(key)
}
