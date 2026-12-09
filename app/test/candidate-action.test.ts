import type { Candidate } from '@xray/shared'
import { describe, expect, it } from 'vitest'

import { candidateAction, candidateHint, resolveText } from '@/features/input/candidate-action'

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const POOL = '6nZfZE76wXYCSnRwmpQs1Dvz9QqyYNEzffDRUccHKvQy'

const raw = (address: string): Candidate => ({ address, hint: 'unknown', source: 'raw' })

describe('candidateAction (paste, share and QR all decide here)', () => {
  it('none: nothing to open, so the entry point says so (field error, toast, or scanner message)', () => {
    expect(candidateAction([])).toEqual({ kind: 'none' })
  })

  it('one: open its X-ray straight away', () => {
    expect(candidateAction([raw(USDC)])).toEqual({ address: USDC, kind: 'one' })
  })

  it('several: ask which, in the order given', () => {
    expect(candidateAction([raw(USDC), raw(BONK)])).toEqual({ candidates: [raw(USDC), raw(BONK)], kind: 'many' })
  })

  it("hands back its own copy of the list, so the caller's array can't change under the sheet", () => {
    const input = [raw(USDC), raw(BONK)]
    const action = candidateAction(input)
    input.pop()
    expect(action.kind === 'many' && action.candidates).toHaveLength(2)
  })
})

describe('resolveText', () => {
  it('finds nothing in text without an address', () => {
    expect(resolveText('')).toEqual({ kind: 'none' })
    expect(resolveText('hello')).toEqual({ kind: 'none' })
    expect(resolveText('hello world')).toEqual({ kind: 'none' })
    expect(resolveText('https://example.com/token/abc')).toEqual({ kind: 'none' })
  })

  it('opens a single address directly', () => {
    expect(resolveText(USDC)).toEqual({ address: USDC, kind: 'one' })
    expect(resolveText(`  ${USDC}\n`)).toEqual({ address: USDC, kind: 'one' })
  })

  it('opens the token in a shared post with a pump.fun link', () => {
    const post = `New launch 🚀 https://pump.fun/coin/${BONK} get in early`
    expect(resolveText(post)).toEqual({ address: BONK, kind: 'one' })
  })

  it('opens the token in a Solana Pay QR code', () => {
    expect(resolveText(`solana:${USDC}?label=USDC`)).toEqual({ address: USDC, kind: 'one' })
  })

  it('treats the same address twice as one', () => {
    expect(resolveText(`${USDC} and again ${USDC}`)).toEqual({ address: USDC, kind: 'one' })
  })

  it('asks which one when there are several, links first', () => {
    const outcome = resolveText(`check ${USDC} or https://dexscreener.com/solana/${POOL}`)
    expect(outcome.kind).toBe('many')
    if (outcome.kind !== 'many') return
    expect(outcome.candidates.map((c) => [c.address, candidateHint(c)])).toEqual([
      [POOL, 'pool link'],
      [USDC, 'address'],
    ])
  })

  it('lists at most 5', () => {
    const many = Array.from({ length: 7 }, (_, i) => `${'1'.repeat(31)}${'ABCDEFG'[i]}`).join(' ')
    const outcome = resolveText(many)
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
