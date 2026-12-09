import type { ReactNode } from 'react'
import { View } from 'react-native'

import type { IconName } from '@/theme/components/Icon'
import { IconTile } from '@/theme/components/IconTile'
import { Text } from '@/theme/components/Text'
import { cx } from '@/theme/cx'

export type EmptyStateProps = {
  /** Buttons that get the person moving again. */
  actions?: ReactNode
  body: string
  className?: string
  icon: IconName
  title: string
}

/** What a screen shows when it has nothing yet: what goes here, and how to fill it. */
export function EmptyState({ actions, body, className, icon, title }: EmptyStateProps) {
  return (
    <View className={cx('items-center gap-4 px-2 py-8', className)}>
      <IconTile icon={icon} size="lg" />
      <View className="items-center gap-2">
        <Text className="text-center" variant="heading">
          {title}
        </Text>
        <Text className="max-w-80 text-center">{body}</Text>
      </View>
      {actions ? <View className="mt-2 gap-3 self-stretch">{actions}</View> : null}
    </View>
  )
}
