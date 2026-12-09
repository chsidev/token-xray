import { describe, expect, it } from 'vitest'

import { countUpAt, LIST_ENTER_MS, listEnterDelay } from '@/theme/motion'
import { motion } from '@/theme/tokens'

describe('countUpAt', () => {
  const D = motion.slow

  it('lands exactly on the number when the time is up, and stays there', () => {
    for (const target of [1, 2, 3, 7, 11]) {
      expect(countUpAt(D, target, D)).toBe(target)
      expect(countUpAt(D * 5, target, D)).toBe(target)
    }
  })

  it('climbs without ever going back or past the number', () => {
    for (const target of [2, 3, 5, 11]) {
      let last = 0
      for (let t = 0; t <= D; t += 4) {
        const shown = countUpAt(t, target, D)
        expect(Number.isInteger(shown)).toBe(true)
        expect(shown).toBeGreaterThanOrEqual(last)
        expect(shown).toBeLessThanOrEqual(target)
        last = shown
      }
    }
  })

  it('actually counts: a bigger number shows values on the way up', () => {
    const seen = new Set<number>()
    for (let t = 0; t <= D; t += 4) {
      seen.add(countUpAt(t, 5, D))
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5])
  })

  it('never shows 0 on the way to a real count, since "0 red flags" would be false', () => {
    for (const target of [1, 2, 3, 11]) {
      expect(countUpAt(0, target, D)).toBeGreaterThanOrEqual(1)
      expect(countUpAt(1, target, D)).toBeGreaterThanOrEqual(1)
    }
  })

  it('shows 0 and 1 as they are: nothing to count', () => {
    expect(countUpAt(0, 0, D)).toBe(0)
    expect(countUpAt(0, 1, D)).toBe(1)
  })

  it('eases out: most of the climb happens early', () => {
    expect(countUpAt(D / 3, 10, D)).toBeGreaterThanOrEqual(6)
  })

  it('shows anything it cannot count (a fraction, a negative, a bad clock) as is', () => {
    expect(countUpAt(10, 2.5, D)).toBe(2.5)
    expect(countUpAt(10, -3, D)).toBe(-3)
    expect(countUpAt(Number.NaN, 4, D)).toBe(4)
    expect(countUpAt(-50, 4, D)).toBe(1)
    expect(countUpAt(10, 4, 0)).toBe(4)
  })
})

describe('listEnterDelay', () => {
  it('starts the first row at once and staggers the next ones', () => {
    expect(listEnterDelay(0)).toBe(0)
    expect(listEnterDelay(1)).toBeGreaterThan(0)
    expect(listEnterDelay(2)).toBeGreaterThan(listEnterDelay(1))
  })

  it('keeps every row, however far down, finished within the 300 ms motion budget', () => {
    for (const index of [0, 1, 2, 5, 10, 50, 500]) {
      expect(listEnterDelay(index) + LIST_ENTER_MS).toBeLessThanOrEqual(motion.slow)
    }
  })

  it('treats a nonsense index as the first row', () => {
    expect(listEnterDelay(-2)).toBe(0)
    expect(listEnterDelay(Number.NaN)).toBe(0)
  })
})
