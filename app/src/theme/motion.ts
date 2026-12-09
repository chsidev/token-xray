import { motion } from '@/theme/tokens'

/*
 * The maths behind the app's motion, kept free of React and Reanimated so it can be tested. Every animation fits
 * inside motion.slow (300 ms); with the system's "remove animations" on, nothing here moves (see entering.ts and
 * use-count-up.ts).
 */

/** How long one list row takes to fade and rise into place. */
export const LIST_ENTER_MS = motion.base
/** Gap between one row starting and the next. */
const LIST_STAGGER_MS = 30
/** The last rows start together, so the whole list is in place by motion.slow. */
const LIST_DELAY_MAX_MS = motion.slow - LIST_ENTER_MS

/** When row `index` starts its entrance: staggered from the top, capped so the list settles within 300 ms. */
export function listEnterDelay(index: number): number {
  if (!(index > 0)) {
    return 0
  }
  return Math.min(Math.floor(index) * LIST_STAGGER_MS, LIST_DELAY_MAX_MS)
}

/**
 * The number a count-up shows `elapsedMs` into a `durationMs` climb to `target`, easing out. It starts at 1, never
 * 0: "0 red flags" on the way to "3 red flags" would be a false statement, however brief. Counts of 0 or 1, and
 * anything that isn't a whole count, show as they are.
 */
export function countUpAt(elapsedMs: number, target: number, durationMs: number): number {
  if (!Number.isInteger(target) || target <= 1 || !(durationMs > 0) || Number.isNaN(elapsedMs)) {
    return target
  }
  const progress = Math.min(1, Math.max(0, elapsedMs) / durationMs)
  const eased = 1 - (1 - progress) ** 3
  return Math.min(target, Math.max(1, Math.round(eased * target)))
}
