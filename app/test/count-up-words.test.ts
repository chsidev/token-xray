import { headlineFor, type Verdict } from '@xray/shared'
import { describe, expect, it } from 'vitest'

import { flaggedWords, summaryFor } from '@/features/wallet/wallet-copy'
import { countedHeadline } from '@/features/xray/verdict-copy'
import { countUpAt } from '@/theme/motion'
import { motion } from '@/theme/tokens'

/** Every number a count-up to `target` puts on screen, frame by frame. */
function framesTo(target: number): number[] {
  const shown = new Set<number>()
  for (let t = 0; t <= motion.slow; t += 1) {
    shown.add(countUpAt(t, target, motion.slow))
  }
  return [...shown]
}

const verdict = (tone: Verdict['tone'], reds: number, yellows: number) =>
  ({ headline: headlineFor({ reds, tone, yellows }), reds, tone, yellows }) as Verdict

describe('M1: the result hero never reads "1 red flags" while its count climbs', () => {
  it('words agree with the number shown on every frame, for red flags and things to watch', () => {
    for (const [tone, reds, yellows] of [
      ['red', 2, 0],
      ['red', 3, 4],
      ['red', 11, 0],
      ['yellow', 0, 2],
      ['yellow', 0, 5],
    ] as const) {
      const counted = countedHeadline(verdict(tone, reds, yellows))!
      expect(counted.count).toBe(tone === 'red' ? reds : yellows)
      for (const shown of framesTo(counted.count)) {
        const line = `${shown} ${counted.words(shown)}`
        expect(line).toBe(headlineFor({ reds: shown, tone, yellows: shown }))
        expect(line).not.toMatch(/^1 (red flags|things to watch)$/)
      }
    }
  })

  it('shows the headline itself once the count lands', () => {
    const counted = countedHeadline(verdict('red', 3, 1))!
    expect(`${counted.count} ${counted.words(counted.count)}`).toBe('3 red flags')
    expect(countedHeadline(verdict('yellow', 0, 1))!.words(1)).toBe('thing to watch')
  })

  it('has no count for a headline without one', () => {
    expect(countedHeadline(verdict('green', 0, 0))).toBeNull()
    expect(countedHeadline(verdict('unknown', 0, 0))).toBeNull()
  })
})

describe('M1: the My wallet hero never reads "1 of your tokens have red flags" while its count climbs', () => {
  it('words agree with the number shown on every frame, for your wallet and a viewed one', () => {
    for (const perspective of ['own', 'viewed'] as const) {
      for (const shown of framesTo(4)) {
        const words = flaggedWords(shown, perspective)
        expect(words).toMatch(shown === 1 ? / has a red flag$/ : / have red flags$/)
      }
    }
    expect(flaggedWords(1, 'own')).toBe('of your tokens has a red flag')
    expect(flaggedWords(2, 'viewed')).toBe('of these tokens have red flags')
  })

  it('is the same wording the summary uses once the count lands', () => {
    const summary = summaryFor(
      { counts: { checked: 10, failed: 0, flagged: 3, top: 10 }, error: null, outcome: 'checked' },
      'own',
    )
    expect(summary.words).toBe(flaggedWords(3, 'own'))
    expect(summary.headline).toBe(`3 ${flaggedWords(3, 'own')}`)
  })
})
