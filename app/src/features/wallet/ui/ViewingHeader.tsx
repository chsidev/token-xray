import { Pressable, View } from 'react-native'

import { ellipsify } from '@/features/wallet/util/ellipsify'
import { VIEWING_NOTE } from '@/features/wallet/wallet-copy'
import { Icon } from '@/theme/components/Icon'
import { Text } from '@/theme/components/Text'
import { colors } from '@/theme/tokens'

export type ViewingHeaderProps = {
  address: string
  onBack: () => void
}

/** Says whose tokens these are when they aren't the signed-in wallet's, with the way back to My wallet. */
export function ViewingHeader({ address, onBack }: ViewingHeaderProps) {
  return (
    <View className="gap-2 pt-1">
      <Pressable
        accessibilityLabel="Back to My wallet"
        accessibilityRole="button"
        className="-ml-2 min-h-11 flex-row items-center gap-1 self-start rounded-full pr-3.5 pl-1.5 active:bg-surface-2"
        hitSlop={4}
        onPress={onBack}
      >
        <Icon color={colors.accent} name="back" size={20} strokeWidth={2.4} />
        <Text tone="accent" variant="label">
          My wallet
        </Text>
      </Pressable>
      <Text accessibilityLabel={`Viewing wallet ${address}`} variant="title">
        {`Viewing ${ellipsify(address)}`}
      </Text>
      <Text accessibilityLabel={`Full address ${address}`} selectable tone="faint" variant="mono">
        {address}
      </Text>
      <Text variant="caption">{VIEWING_NOTE}</Text>
    </View>
  )
}
