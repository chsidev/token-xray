import type { Verdict } from '@xray/shared'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { announce, outcomeAnnouncement } from '@/features/xray/announce'
import { errorCopy } from '@/features/xray/error-copy'
import { spokenVerdict } from '@/features/xray/verdict-copy'

// The real react-native can't load in Node; only the announcer is needed.
const announceForAccessibility = vi.fn()
vi.mock('react-native', () => ({
  AccessibilityInfo: { announceForAccessibility: (m: string) => announceForAccessibility(m) },
}))

const ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

const verdict = (headline: string, subline: string): Verdict => ({
  checks: [],
  headline,
  reds: 0,
  subline,
  tone: 'yellow',
  unknowns: 2,
  yellows: 5,
})

beforeEach(() => announceForAccessibility.mockClear())

describe('spokenVerdict', () => {
  it('says the headline, then the rest of the subline without repeating it', () => {
    expect(spokenVerdict(verdict('5 things to watch', "5 things to watch · 2 we couldn't check"))).toBe(
      "5 things to watch, and 2 we couldn't check.",
    )
    expect(spokenVerdict(verdict('1 red flag', "1 red flag · 4 things to watch · 1 we couldn't check"))).toBe(
      "1 red flag, and 4 things to watch, 1 we couldn't check.",
    )
    expect(spokenVerdict(verdict('2 things to watch', '2 things to watch'))).toBe(
      '2 things to watch, Nothing else to watch.',
    )
    expect(spokenVerdict(verdict('Not enough data', "We couldn't check 7 of 11 things."))).toBe(
      "Not enough data, We couldn't check 7 of 11 things.",
    )
  })
})

describe('outcomeAnnouncement', () => {
  it('a verdict is announced as the hero says it', () => {
    const v = verdict('3 red flags', "3 red flags · 3 we couldn't check")
    expect(outcomeAnnouncement({ verdict: v })).toBe(spokenVerdict(v))
  })

  it.each(['invalid', 'not_found', 'rate_limited', 'upstream', 'offline'] as const)(
    'a %s failure is announced by its title',
    (kind) => {
      expect(outcomeAnnouncement({ address: ADDRESS, errorKind: kind })).toBe(errorCopy(kind, ADDRESS).title)
    },
  )

  it('uses the exact error titles', () => {
    expect(outcomeAnnouncement({ address: ADDRESS, errorKind: 'not_found' })).toBe(
      "We couldn't find this token on Solana.",
    )
    expect(outcomeAnnouncement({ address: ADDRESS, errorKind: 'offline' })).toBe("You're offline.")
  })
})

describe('announce', () => {
  it('hands the sentence to the platform screen reader', () => {
    announce("5 things to watch, and 2 we couldn't check.")
    expect(announceForAccessibility).toHaveBeenCalledExactlyOnceWith("5 things to watch, and 2 we couldn't check.")
  })
})
