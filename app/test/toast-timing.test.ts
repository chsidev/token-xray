import { describe, expect, it } from 'vitest'

import { TOAST_MS, toastClock, toastDuration, toastOnScreen } from '@/theme/toast-timing'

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

describe('toastClock (when a toast is shown, when its time runs, and when it goes)', () => {
  it('has nothing to do without a toast', () => {
    expect(toastClock({ onScreen: true, timedId: null, toastId: null })).toBe('none')
    expect(toastClock({ onScreen: false, timedId: 7, toastId: null })).toBe('none')
  })

  it('shows a new toast, and its time has not started until it has finished appearing', () => {
    expect(toastClock({ onScreen: true, timedId: null, toastId: 7 })).toBe('appearing')
  })

  it('runs its time once it has appeared on screen', () => {
    expect(toastClock({ onScreen: true, timedId: 7, toastId: 7 })).toBe('running')
  })

  it('holds a toast nobody has seen yet while the app is off screen, so its whole time is seen later', () => {
    expect(toastClock({ onScreen: false, timedId: null, toastId: 7 })).toBe('waiting')
  })

  it('M3: takes down a toast whose time had started when the app left the screen, so it never replays later', () => {
    expect(toastClock({ onScreen: false, timedId: 7, toastId: 7 })).toBe('dismiss')
  })

  it("a new toast doesn't inherit the started time of the one it replaced", () => {
    expect(toastClock({ onScreen: true, timedId: 6, toastId: 7 })).toBe('appearing')
    expect(toastClock({ onScreen: false, timedId: 6, toastId: 7 })).toBe('waiting')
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
