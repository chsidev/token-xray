import { describe, expect, it } from 'vitest'

import type { ApiErrorKind } from '@/api/errors'
import type { HoldingsErrorKind } from '@/features/wallet/holdings'
import type { WalletView } from '@/features/wallet/rank'
import {
  CHECK_ANY_BODY,
  emptyCopy,
  formatAmount,
  holdingPhrase,
  holdingsErrorCopy,
  INVALID_WALLET_ADDRESS,
  loadingCopy,
  pricedNote,
  summaryFor,
  valueLabel,
  VIEWING_NOTE,
  type Perspective,
} from '@/features/wallet/wallet-copy'

type Counts = WalletView['counts']

const checked = (counts: Partial<Counts>): Pick<WalletView, 'counts' | 'error' | 'outcome'> => ({
  counts: { checked: 0, failed: 0, flagged: 0, top: 10, ...counts },
  error: null,
  outcome: 'checked',
})

const failedWith = (
  outcome: 'prices_failed' | 'snapshots_failed',
  error: ApiErrorKind,
): Pick<WalletView, 'counts' | 'error' | 'outcome'> => ({
  counts: { checked: 0, failed: outcome === 'snapshots_failed' ? 10 : 0, flagged: 0, top: 10 },
  error,
  outcome,
})

const BANNED = /\b(safe|buy)\b/i

describe('summaryFor: the hero over the checked top tokens', () => {
  it('counts the tokens with red flags, riskiest listed first', () => {
    expect(summaryFor(checked({ checked: 10, flagged: 2 }), 'own')).toEqual({
      body: 'We checked your 10 most valuable tokens. Riskiest first.',
      count: 2,
      headline: '2 of your tokens have red flags',
      retry: false,
      tone: 'red',
      words: 'of your tokens have red flags',
    })
  })

  it('uses the singular for one', () => {
    const summary = summaryFor(checked({ checked: 10, flagged: 1 }), 'own')
    expect(summary.headline).toBe('1 of your tokens has a red flag')
    expect(summary.words).toBe('of your tokens has a red flag')
  })

  it('says no red flags when none of the checked tokens has one, without calling it green', () => {
    expect(summaryFor(checked({ checked: 10 }), 'own')).toEqual({
      body: 'We checked your 10 most valuable tokens. Open one for its full X-ray.',
      count: null,
      headline: 'No red flags in your top tokens',
      retry: false,
      tone: 'neutral',
      words: null,
    })
  })

  it('says how many it checked when the wallet has fewer than 10 priced', () => {
    expect(summaryFor(checked({ checked: 3, top: 3 }), 'own').body).toBe(
      'We checked your 3 most valuable tokens. Open one for its full X-ray.',
    )
    expect(summaryFor(checked({ checked: 1, top: 1 }), 'own').body).toBe(
      'We checked your most valuable token. Open one for its full X-ray.',
    )
  })

  it('does not count tokens the Worker left out as clean, and says how many', () => {
    const none = summaryFor(checked({ checked: 7, failed: 3 }), 'own')
    expect(none.headline).toBe('No red flags in the tokens we could check')
    expect(none.body).toBe("We checked 7 of your 10 most valuable tokens. We couldn't check the other 3.")
    expect(none.tone).toBe('neutral')

    const some = summaryFor(checked({ checked: 9, failed: 1, flagged: 2 }), 'own')
    expect(some.headline).toBe('2 of your tokens have red flags')
    expect(some.body).toBe("We checked 9 of your 10 most valuable tokens. We couldn't check the other one.")
  })

  it('offers a retry when none of the checks came back', () => {
    expect(summaryFor(checked({ failed: 10 }), 'own')).toEqual({
      body: 'Try again, or tap a token to check it on its own.',
      count: null,
      headline: "We couldn't check your top tokens",
      retry: true,
      tone: 'unknown',
      words: null,
    })
  })

  it('says nothing was checked when no token has a market price', () => {
    expect(summaryFor({ ...checked({ top: 0 }), outcome: 'none_priced' }, 'own')).toEqual({
      body: 'So nothing was checked automatically. Tap a token to check it.',
      count: null,
      headline: 'None of your tokens has a market price',
      retry: false,
      tone: 'unknown',
      words: null,
    })
  })

  it.each<[ApiErrorKind, string]>([
    ['rate_limited', 'Too many checks are running right now. Try again in a minute.'],
    ['offline', 'Check your Wi-Fi or mobile data, then try again.'],
    ['upstream', 'Try again, or tap a token to check it on its own.'],
  ])('explains a pricing failure (%s) and offers a retry', (error, hint) => {
    expect(summaryFor(failedWith('prices_failed', error), 'own')).toEqual({
      body: `Prices didn't load, so nothing was checked automatically. ${hint}`,
      count: null,
      headline: "We couldn't rank your tokens right now",
      retry: true,
      tone: 'unknown',
      words: null,
    })
  })

  it('explains a check failure and offers a retry', () => {
    expect(summaryFor(failedWith('snapshots_failed', 'offline'), 'own')).toEqual({
      body: "The checks didn't come back. Check your Wi-Fi or mobile data, then try again.",
      count: null,
      headline: "We couldn't check your top tokens right now",
      retry: true,
      tone: 'unknown',
      words: null,
    })
  })

  it('talks about "these tokens", not "your tokens", for an address someone entered', () => {
    const view = (s: ReturnType<typeof checked>) => summaryFor(s, 'viewed')
    expect(view(checked({ checked: 10, flagged: 2 })).headline).toBe('2 of these tokens have red flags')
    expect(view(checked({ checked: 10, flagged: 1 })).headline).toBe('1 of these tokens has a red flag')
    expect(view(checked({ checked: 10, flagged: 1 })).body).toBe(
      'We checked the 10 most valuable tokens in this wallet. Riskiest first.',
    )
    expect(view(checked({ checked: 10 })).headline).toBe("No red flags in this wallet's top tokens")
    expect(view(checked({ checked: 1, top: 1 })).body).toBe(
      'We checked the most valuable token in this wallet. Open one for its full X-ray.',
    )
    expect(view(checked({ checked: 7, failed: 3 })).body).toBe(
      "We checked 7 of the 10 most valuable tokens in this wallet. We couldn't check the other 3.",
    )
    expect(view(checked({ failed: 10 })).headline).toBe("We couldn't check this wallet's top tokens")
    expect(view({ ...checked({ top: 0 }), outcome: 'none_priced' }).headline).toBe(
      'None of these tokens has a market price',
    )
    expect(view(failedWith('prices_failed', 'upstream')).headline).toBe(
      "We couldn't rank this wallet's tokens right now",
    )
    expect(view(failedWith('snapshots_failed', 'upstream')).headline).toBe(
      "We couldn't check this wallet's top tokens right now",
    )
  })

  it('never says "safe" or "buy", and a viewed wallet never says "your"', () => {
    const states = [
      checked({ checked: 10, flagged: 2 }),
      checked({ checked: 10, flagged: 1 }),
      checked({ checked: 10 }),
      checked({ checked: 7, failed: 3 }),
      checked({ failed: 10 }),
      { ...checked({ top: 0 }), outcome: 'none_priced' as const },
      failedWith('prices_failed', 'rate_limited'),
      failedWith('snapshots_failed', 'upstream'),
    ]
    for (const perspective of ['own', 'viewed'] as Perspective[]) {
      for (const state of states) {
        const { body, headline } = summaryFor(state, perspective)
        expect(`${headline} ${body}`).not.toMatch(BANNED)
        if (perspective === 'viewed') {
          expect(`${headline} ${body}`).not.toMatch(/\byour\b/i)
        }
      }
    }
  })
})

describe('pricedNote', () => {
  it('says how many of the tokens were priced when the wallet holds more than 200', () => {
    const view = { outcome: 'checked' as const, priced: { count: 200, total: 340 } }
    expect(pricedNote(view, 'own')).toBe('We priced 200 of your 340 tokens. The rest are listed last.')
    expect(pricedNote(view, 'viewed')).toBe('We priced 200 of the 340 tokens in this wallet. The rest are listed last.')
  })

  it('says nothing when every token was priced, or when pricing failed', () => {
    expect(pricedNote({ outcome: 'checked', priced: { count: 40, total: 40 } }, 'own')).toBeNull()
    expect(pricedNote({ outcome: 'prices_failed', priced: { count: 0, total: 340 } }, 'own')).toBeNull()
  })
})

describe('the other states', () => {
  it.each<[HoldingsErrorKind, string, string, boolean]>([
    ['rate_limited', 'The Solana network is busy right now.', 'Try again in a minute.', true],
    ['offline', "We couldn't reach the Solana network.", 'Check your Wi-Fi or mobile data, then try again.', true],
    [
      'failed',
      "We couldn't read this wallet.",
      "The Solana network sent an answer we couldn't use. Try again in a moment.",
      true,
    ],
  ])('a wallet read failure (%s) reads the same for any wallet', (kind, title, body, retry) => {
    expect(holdingsErrorCopy(kind, 'own')).toMatchObject({ body, retry, title })
    expect(holdingsErrorCopy(kind, 'viewed')).toEqual(holdingsErrorCopy(kind, 'own'))
  })

  it('an entered address the RPC refuses asks the person to check what they copied, with no retry', () => {
    expect(holdingsErrorCopy('invalid', 'viewed')).toMatchObject({
      body: "The Solana network doesn't accept it as a wallet address. Check that you copied all of it.",
      retry: false,
      title: "We couldn't read this address.",
    })
  })

  it('the signed-in wallet refused by the RPC offers a retry and never suggests a typo', () => {
    const copy = holdingsErrorCopy('invalid', 'own')
    expect(copy).toMatchObject({
      body: "The Solana network didn't accept the request for your wallet. Try again in a moment.",
      retry: true,
      title: "We couldn't read your wallet.",
    })
    expect(`${copy.title} ${copy.body}`).not.toMatch(/cop(y|ied)|typo|mistype/i)
  })

  it('an empty wallet points at the check-any-address field', () => {
    expect(emptyCopy('own')).toEqual({
      body: 'We list tokens with a balance. SOL and NFTs are left out. To see a check at work, try any wallet address below.',
      title: 'No tokens in this wallet yet',
    })
    expect(emptyCopy('viewed')).toEqual({
      body: "This address holds no tokens with a balance. SOL and NFTs are left out. If it's a token's own address, check it as a token.",
      title: 'No tokens in this wallet',
    })
  })

  it('loading says what it is doing', () => {
    expect(loadingCopy('own')).toBe('Reading your wallet…')
    expect(loadingCopy('viewed')).toBe('Reading this wallet…')
    expect(loadingCopy('own', 14)).toBe('Found 14 tokens. Checking the most valuable…')
    expect(loadingCopy('viewed', 1)).toBe('Found 1 token. Checking it…')
  })

  it('says only what is true about saving: entered wallet addresses are not kept, token checks may be', () => {
    expect(CHECK_ANY_BODY).toBe(
      "See the red flags in any Solana wallet's tokens. Wallet addresses you enter aren't saved.",
    )
    expect(VIEWING_NOTE).toBe("Read from the public blockchain. This address isn't saved.")
    // A token checked from here lands in Recents, so neither may claim that nothing at all is saved.
    for (const text of [CHECK_ANY_BODY, VIEWING_NOTE]) {
      expect(text).not.toMatch(/nothing/i)
    }
  })

  it('an address that is not a wallet address gets an inline error', () => {
    expect(INVALID_WALLET_ADDRESS).toBe("That isn't a Solana wallet address. They're 32 to 44 letters and numbers.")
  })
})

describe('formatAmount', () => {
  it.each<[number, string]>([
    [12.5, '12.5'],
    [3, '3'],
    [1.234567, '1.23'],
    [1234.56, '1,235'],
    [999_999, '999,999'],
    [1_500_000, '1.5M'],
    [2_340_000_000, '2.34B'],
    [7_000_000_000_000, '7T'],
    [0.5, '0.5'],
    [0.001234, '0.00123'],
    [0.0000004, '<0.000001'],
  ])('%d -> %s', (n, text) => {
    expect(formatAmount(n)).toBe(text)
  })
})

describe('valueLabel', () => {
  it('shows the value in USD, or why there is none', () => {
    expect(valueLabel({ asked: true, value: 1234.4 })).toBe('$1,234')
    expect(valueLabel({ asked: true, value: null })).toBe('No price')
    expect(valueLabel({ asked: false, value: null })).toBe('Not priced')
  })
})

describe('holdingPhrase (what a row says about its value, aloud)', () => {
  it('says what a priced holding is worth', () => {
    expect(holdingPhrase({ asked: true, uiAmount: 1_500_000, value: 1234.4 })).toBe('Worth $1,234, 1.5M held')
  })

  it('I3: never says "Worth" or "$0" for a token without a price, however much of it is held', () => {
    const dust = holdingPhrase({ asked: true, uiAmount: 100.04e12, value: null })
    expect(dust).toBe('No price, 100.04T held')
    expect(holdingPhrase({ asked: false, uiAmount: 3, value: null })).toBe('Not priced, 3 held')
    for (const phrase of [dust, holdingPhrase({ asked: false, uiAmount: 3, value: null })]) {
      expect(phrase).not.toMatch(/worth|\$0/i)
    }
  })
})
