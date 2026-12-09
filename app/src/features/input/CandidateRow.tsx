import type { Candidate } from '@xray/shared'
import { Pressable, View } from 'react-native'

import { candidateHint } from '@/features/input/candidate-action'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { Icon } from '@/theme/components/Icon'
import { Text } from '@/theme/components/Text'
import { colors } from '@/theme/tokens'

/** One address found in the pasted text; a tap X-rays it. */
export function CandidateRow({ candidate, onPress }: { candidate: Candidate; onPress: () => void }) {
  const hint = candidateHint(candidate)
  const short = ellipsify(candidate.address, 6)

  return (
    <Pressable
      accessibilityHint="X-rays this address."
      accessibilityLabel={`${short}, ${hint}`}
      accessibilityRole="button"
      className="min-h-13 flex-row items-center gap-3 rounded-md border border-line-3 bg-ground px-3.5 py-2.5 active:bg-surface-2"
      onPress={onPress}
    >
      <View className="flex-1 gap-0.5">
        <Text tone="ink" variant="mono">
          {short}
        </Text>
        <Text variant="caption">{hint}</Text>
      </View>
      <Icon color={colors.faint} name="chevron" size={18} />
    </Pressable>
  )
}
