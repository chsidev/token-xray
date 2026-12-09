import { plural, type Candidate } from '@xray/shared'
import { useState } from 'react'
import { View } from 'react-native'

import { CandidateRow } from '@/features/input/CandidateRow'
import { Sheet } from '@/theme/components/Sheet'

const FOUND_IN = { qr: 'in that QR code', share: 'in what you shared' } as const

export type PickCandidateSheetProps = {
  /** The addresses to choose from; null keeps the sheet closed. */
  candidates: readonly Candidate[] | null
  onClose: () => void
  onPick: (address: string) => void
  /** Where they came from, for the line under the title. */
  source: keyof typeof FOUND_IN
}

/** Several addresses arrived at once (a share or a QR code): the person picks the one to X-ray. */
export function PickCandidateSheet({ candidates, onClose, onPick, source }: PickCandidateSheetProps) {
  // Keep the last list while the sheet fades out, so its rows and count don't change before it's gone.
  const [shown, setShown] = useState(candidates)
  if (candidates !== null && candidates !== shown) {
    setShown(candidates)
  }
  const list = candidates ?? shown ?? []

  return (
    <Sheet
      description={`We found ${plural(list.length, 'address', 'addresses')} ${FOUND_IN[source]}.`}
      onClose={onClose}
      title="Pick the one to X-ray"
      visible={candidates !== null}
    >
      <View className="gap-2">
        {list.map((candidate) => (
          <CandidateRow candidate={candidate} key={candidate.address} onPress={() => onPick(candidate.address)} />
        ))}
      </View>
    </Sheet>
  )
}
