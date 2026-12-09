import { describe, expect, it } from 'vitest'

import { TOAST_MS, toastDuration, toastOnScreen } from '@/theme/toast-timing'

describe('toastOnScreen', () => {
  it('waits while the launch splash still covers the app (a share that found nothing, on a cold start)', () => {
    expect(toastOnScreen({ appState: 'active', splashDown: false })).toBe(false)
  })

  it("waits while another window is in front, like Android's permission prompt after Watch", () => {
    expect(toastOnScreen({ appState: 'background', splashDown: true })).toBe(false)
  })

  it('shows once the person can see the app', () => {
    expect(toastOnScreen({ appState: 'active', splashDown: true })).toBe(true)
  })

  it("never waits on a state it can't read, so a toast can't get stuck", () => {
    for (const appState of ['unknown', 'inactive', 'extension', null, undefined]) {
      expect(toastOnScreen({ appState, splashDown: true })).toBe(true)
    }
  })
})

describe('toastDuration', () => {
  it('is at least 4 s, even when Android answers 0 (no accessibility service)', () => {
    expect(TOAST_MS).toBe(4000)
    expect(toastDuration(0)).toBe(TOAST_MS)
    expect(toastDuration(2500)).toBe(TOAST_MS)
    expect(toastDuration(Number.NaN)).toBe(TOAST_MS)
  })

  it("is longer when the person's accessibility settings ask for more time", () => {
    expect(toastDuration(10_000)).toBe(10_000)
  })
})
