/** How long a toast stays up once the person can see it, unless Android's accessibility settings ask for longer. */
export const TOAST_MS = 4000

/**
 * Whether a toast can be seen right now. Not while the launch splash still covers the app (a share that started
 * the app and found nothing raises its toast before the splash is down), and not while another window is in front
 * (Android's notification prompt after the first Watch). A toast raised then waits, so its whole time is seen. A
 * state it can't read counts as on screen, so a toast never gets stuck.
 */
export function toastOnScreen({
  appState,
  splashDown,
}: {
  appState: string | null | undefined
  splashDown: boolean
}): boolean {
  return splashDown && appState !== 'background'
}

/**
 * Where the toast stands:
 *  - none:      there is no toast
 *  - appearing: on screen, its time not started yet (it starts once the toast has finished appearing)
 *  - running:   on screen, its time running
 *  - waiting:   raised while the app was off screen and not seen yet; it appears when the app is back
 *  - dismiss:   its time had started when the app left the screen. It was seen, so it goes now rather than come
 *               back, maybe hours later, with a fresh 4 s
 * `timedId` is the id of the toast whose time has started, if any; an older toast's id says nothing about this one.
 */
export type ToastClock = 'none' | 'appearing' | 'running' | 'waiting' | 'dismiss'

export function toastClock({
  onScreen,
  timedId,
  toastId,
}: {
  onScreen: boolean
  timedId: number | null
  toastId: number | null
}): ToastClock {
  if (toastId === null) {
    return 'none'
  }
  const started = timedId === toastId
  if (onScreen) {
    return started ? 'running' : 'appearing'
  }
  return started ? 'dismiss' : 'waiting'
}

/** How long to keep a toast up: Android's recommended time for it, never under TOAST_MS (it answers 0 sometimes). */
export function toastDuration(recommendedMs: number): number {
  return Number.isFinite(recommendedMs) ? Math.max(recommendedMs, TOAST_MS) : TOAST_MS
}
