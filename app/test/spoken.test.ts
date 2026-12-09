import { describe, expect, it } from 'vitest'

import { spoken } from '@/theme/spoken'

describe('spoken', () => {
  it('ends every part as a sentence, so a screen reader pauses between them', () => {
    expect(spoken('Caution', 'GeckoTerminal trust score', 'It rates it 59 out of 100.')).toBe(
      'Caution. GeckoTerminal trust score. It rates it 59 out of 100.',
    )
  })

  it("keeps a part's own ending: a question stays a question, nothing is doubled", () => {
    expect(spoken('Caution', 'Can you sell it?', "We couldn't check this.")).toBe(
      "Caution. Can you sell it? We couldn't check this.",
    )
    expect(spoken('BONK', "We couldn't check this.", 'Worth $1.20, 3 held')).toBe(
      "BONK. We couldn't check this. Worth $1.20, 3 held.",
    )
    expect(spoken('Wait!', 'Loading…')).toBe('Wait! Loading…')
  })

  it('skips parts that are missing or blank, and trims the rest', () => {
    expect(spoken('  Bonk  ', null, undefined, false, '', '   ', 'Checked just now')).toBe('Bonk. Checked just now.')
    expect(spoken()).toBe('')
  })
})
