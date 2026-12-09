import { extractCandidates, type Candidate } from '@xray/shared'

/** What the Check button does with the text in the field. */
export type PasteOutcome =
  | { kind: 'none' }
  | { kind: 'one'; address: string }
  /** Up to 5 (extractCandidates' cap), in the order they appear: the person picks one. */
  | { kind: 'many'; candidates: Candidate[] }

export function resolvePaste(input: string): PasteOutcome {
  const candidates = extractCandidates(input)
  const [first] = candidates
  if (!first) {
    return { kind: 'none' }
  }
  if (candidates.length === 1) {
    return { address: first.address, kind: 'one' }
  }
  return { candidates, kind: 'many' }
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
