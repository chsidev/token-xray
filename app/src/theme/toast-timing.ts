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

/** How long to keep a toast up: Android's recommended time for it, never under TOAST_MS (it answers 0 sometimes). */
export function toastDuration(recommendedMs: number): number {
  return Number.isFinite(recommendedMs) ? Math.max(recommendedMs, TOAST_MS) : TOAST_MS
}
