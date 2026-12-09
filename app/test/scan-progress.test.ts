import { describe, expect, it } from 'vitest'

import { SCAN_MIN_MS, TICK_DONE_MS, TICK_WAITING_MS, ticksAt } from '@/features/xray/scan-progress'

const T = 11

describe('ticksAt', () => {
  it('ticks one per TICK_WAITING_MS while waiting and holds the last check back', () => {
    expect(ticksAt(0, 0, null, T)).toBe(0)
    expect(ticksAt(TICK_WAITING_MS * 3, 0, null, T)).toBe(3)
    expect(ticksAt(60_000, 0, null, T)).toBe(T - 1)
  })

  it('finishes quickly once the answer is in, from wherever it got to', () => {
    const completedAt = TICK_WAITING_MS * 4
    expect(ticksAt(completedAt, 0, completedAt, T)).toBe(4)
    expect(ticksAt(completedAt + TICK_DONE_MS * 2, 0, completedAt, T)).toBe(6)
    expect(ticksAt(completedAt + 10_000, 0, completedAt, T)).toBe(T)
  })

  it('a cached answer ticks everything off within the minimum scan time', () => {
    expect(ticksAt(SCAN_MIN_MS, 0, 0, T)).toBe(T)
  })

  it('jumps ahead after a stalled frame instead of lagging', () => {
    expect(ticksAt(5_000, 0, 4_000, T)).toBe(T)
  })
})
