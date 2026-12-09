import { describe, expect, it } from 'vitest'

import { candidateHint, resolvePaste } from '@/features/input/resolve-paste'

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const POOL = '6nZfZE76wXYCSnRwmpQs1Dvz9QqyYNEzffDRUccHKvQy'

describe('resolvePaste', () => {
  it('finds nothing in text without an address', () => {
    expect(resolvePaste('')).toEqual({ kind: 'none' })
    expect(resolvePaste('hello world')).toEqual({ kind: 'none' })
    expect(resolvePaste('https://example.com/token/abc')).toEqual({ kind: 'none' })
  })

  it('opens a single address directly', () => {
    expect(resolvePaste(USDC)).toEqual({ address: USDC, kind: 'one' })
    expect(resolvePaste(`  ${USDC}\n`)).toEqual({ address: USDC, kind: 'one' })
  })

  it('resolves a pump.fun link to its token', () => {
    expect(resolvePaste(`https://pump.fun/coin/${BONK}`)).toEqual({ address: BONK, kind: 'one' })
  })

  it('treats the same address twice as one', () => {
    expect(resolvePaste(`${USDC} and again ${USDC}`)).toEqual({ address: USDC, kind: 'one' })
  })

  it('asks which one when there are several, links first', () => {
    const outcome = resolvePaste(`check ${USDC} or https://dexscreener.com/solana/${POOL}`)
    expect(outcome.kind).toBe('many')
    if (outcome.kind !== 'many') return
    expect(outcome.candidates.map((c) => [c.address, candidateHint(c)])).toEqual([
      [POOL, 'pool link'],
      [USDC, 'address'],
    ])
  })

  it('lists at most 5', () => {
    const many = Array.from({ length: 7 }, (_, i) => `${'1'.repeat(31)}${'ABCDEFG'[i]}`).join(' ')
    const outcome = resolvePaste(many)
    expect(outcome.kind === 'many' && outcome.candidates.length).toBe(5)
  })
})

describe('candidateHint', () => {
  it('names where each address came from', () => {
    expect(candidateHint({ address: BONK, hint: 'token', source: 'url' })).toBe('token link')
    expect(candidateHint({ address: POOL, hint: 'pool', source: 'url' })).toBe('pool link')
    expect(candidateHint({ address: USDC, hint: 'unknown', source: 'raw' })).toBe('address')
    expect(candidateHint({ address: USDC, hint: 'unknown', source: 'solana-uri' })).toBe('address')
  })
})
