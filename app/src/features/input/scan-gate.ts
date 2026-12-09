/**
 * The camera reports a QR code on every frame it can see it. The gate lets a code through once, then ignores it
 * for as long as it stays in view; it counts again only after it has been out of sight for `quietMs`. A different
 * code goes through straight away.
 */
export type ScanGate = {
  /** True when this sighting should be acted on. */
  accept: (value: string, now: number) => boolean
  /** Treat the last code as just seen, e.g. after closing a sheet it opened, so it doesn't fire again at once. */
  hold: (now: number) => void
}

export const SCAN_QUIET_MS = 2000

export function createScanGate(quietMs: number = SCAN_QUIET_MS): ScanGate {
  let last: { value: string; seenAt: number } | null = null

  return {
    accept: (value, now) => {
      const repeat = last !== null && last.value === value && now - last.seenAt < quietMs
      last = { seenAt: now, value }
      return !repeat
    },
    hold: (now) => {
      if (last !== null) {
        last = { ...last, seenAt: now }
      }
    },
  }
}
