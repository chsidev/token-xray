/** The scan shows at least this long, even for a cached report, so the answer never flashes past. */
export const SCAN_MIN_MS = 900
/** One check ticks off per this while the answer is on its way; the last one waits for the data. */
export const TICK_WAITING_MS = 240
/** Once the answer is in, the rest tick off this fast. */
export const TICK_DONE_MS = 50

/**
 * How many checks show as done at `now`. Driven by the clock rather than one timer per tick, so a busy JS thread
 * makes the list jump ahead instead of falling behind the answer.
 */
export function ticksAt(now: number, startedAt: number, completedAt: number | null, total: number): number {
  const waiting = (until: number) => Math.max(0, Math.min(total - 1, Math.floor((until - startedAt) / TICK_WAITING_MS)))
  if (completedAt === null) {
    return waiting(now)
  }
  return Math.min(total, waiting(completedAt) + Math.floor((now - completedAt) / TICK_DONE_MS))
}
