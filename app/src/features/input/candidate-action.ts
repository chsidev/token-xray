import { extractCandidates, type Candidate } from '@xray/shared'

/**
 * What to do with the addresses found in some text: pasted, shared from another app, or read from a QR code.
 * Every entry point makes the same decision; only how it says "nothing found" differs.
 */
export type CandidateAction =
  /** No Solana address in it: say so. */
  | { kind: 'none' }
  /** Exactly one: open its X-ray straight away. */
  | { kind: 'one'; address: string }
  /** Up to 5 (extractCandidates' cap), in the order they appear: the person picks one. */
  | { kind: 'many'; candidates: Candidate[] }

export function candidateAction(candidates: readonly Candidate[]): CandidateAction {
  const [first] = candidates
  if (!first) {
    return { kind: 'none' }
  }
  if (candidates.length === 1) {
    return { address: first.address, kind: 'one' }
  }
  return { candidates: [...candidates], kind: 'many' }
}

/** Finds the addresses in `text` and decides what to do with them. */
export function resolveText(text: string): CandidateAction {
  return candidateAction(extractCandidates(text))
}

/** How a candidate was found, in words: from a token page link, a pool (trading pair) link, or a bare address. */
export function candidateHint(candidate: Candidate): 'token link' | 'pool link' | 'address' {
  if (candidate.hint === 'pool') {
    return 'pool link'
  }
  if (candidate.hint === 'token' && candidate.source === 'url') {
    return 'token link'
  }
  return 'address'
}
