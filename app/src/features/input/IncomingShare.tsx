import type { Candidate } from '@xray/shared'
import { useRouter } from 'expo-router'
import { useState } from 'react'

import { candidateAction, type CandidateAction } from '@/features/input/candidate-action'
import { PickCandidateSheet } from '@/features/input/PickCandidateSheet'
import { useIncomingShare } from '@/features/input/useIncomingShare'
import { showToast } from '@/theme/toast'

export const NOTHING_SHARED = 'No Solana token address found in what you shared.'

export type IncomingShareProps = {
  /** Told what a share turned into, e.g. to take the launch splash down once the result is on top. */
  onHandled?: (action: CandidateAction) => void
}

/**
 * Handles text shared from another app, wherever the person is in this one: one address opens its X-ray straight
 * away, several open a sheet to pick from, none shows a toast. Mount it once, next to the root navigator.
 */
export function IncomingShare({ onHandled }: IncomingShareProps) {
  const router = useRouter()
  const [choices, setChoices] = useState<Candidate[] | null>(null)

  function open(address: string) {
    router.push({ params: { address }, pathname: '/result/[address]' })
  }

  useIncomingShare((candidates) => {
    const action = candidateAction(candidates)
    setChoices(action.kind === 'many' ? action.candidates : null)
    if (action.kind === 'one') {
      open(action.address)
    } else if (action.kind === 'none') {
      showToast(NOTHING_SHARED)
    }
    onHandled?.(action)
  })

  return (
    <PickCandidateSheet
      candidates={choices}
      onClose={() => setChoices(null)}
      onPick={(address) => {
        setChoices(null)
        open(address)
      }}
      source="share"
    />
  )
}
