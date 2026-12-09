import type { ReactNode } from 'react'
import { View } from 'react-native'

import { IconButton } from '@/theme/components/IconButton'
import { Text } from '@/theme/components/Text'
import { TOP_BAR_HEIGHT } from '@/theme/tokens'

export type TopBarProps = {
  /** `back` for pushed screens, `close` for screens that slide up. */
  action?: 'back' | 'close'
  onAction: () => void
  /** Right-hand slot, e.g. a share button. */
  right?: ReactNode
  title?: string
}

/** The bar at the top of a stacked screen: a 44 px back or close button, an optional centred title. */
export function TopBar({ action = 'back', onAction, right, title }: TopBarProps) {
  return (
    <View className="flex-row items-center justify-between px-2" style={{ height: TOP_BAR_HEIGHT }}>
      <IconButton
        icon={action === 'back' ? 'back' : 'close'}
        label={action === 'back' ? 'Back' : 'Close'}
        onPress={onAction}
      />
      {title ? (
        <Text className="flex-1 text-center" numberOfLines={1} variant="headline">
          {title}
        </Text>
      ) : (
        <View className="flex-1" />
      )}
      <View className="min-w-11 items-end">{right}</View>
    </View>
  )
}
