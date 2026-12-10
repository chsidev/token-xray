import { describe, expect, it } from 'vitest'

import { errorCopy } from '@/features/xray/error-copy'

const ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

describe('errorCopy: upstream (M7)', () => {
  // The same screen shows for a Worker error, an unreadable answer and a CoinGecko outage, so it blames no one.
  it('is neutral about where the failure was', () => {
    const copy = errorCopy('upstream', ADDRESS)
    expect(copy).toEqual({
      body: 'Something went wrong while fetching it. It usually clears up within a minute.',
      icon: 'server',
      title: "We couldn't get this token's data. Try again.",
    })
    expect(`${copy.title} ${copy.body}`).not.toMatch(/geckoterminal|coingecko|data source/i)
  })
})
