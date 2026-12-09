import type { ReactNode } from 'react'
import { View } from 'react-native'

import { Icon, type IconName } from '@/theme/components/Icon'
import { Text } from '@/theme/components/Text'
import { cx } from '@/theme/cx'
import { colors } from '@/theme/tokens'

export type NoticeProps = {
  action?: ReactNode
  body: string
  className?: string
  icon?: IconName
  title: string
}

/**
 * A calm inline message: something didn't happen and here's what to do. Deliberately not red; red in this
 * app means a red flag on a token, never "you did something wrong".
 */
export function Notice({ action, body, className, icon = 'info', title }: NoticeProps) {
  return (
    <View
      accessibilityLiveRegion="polite"
      accessible={!action}
      className={cx('flex-row gap-3 rounded-lg border border-line-3 bg-surface-2 p-4', className)}
    >
      <View className="pt-0.5">
        <Icon color={colors.accent} name={icon} size={20} />
      </View>
      <View className="flex-1 gap-1">
        <Text tone="ink" variant="label">
          {title}
        </Text>
        <Text variant="callout" tone="muted">
          {body}
        </Text>
        {action ? <View className="mt-2 flex-row">{action}</View> : null}
      </View>
    </View>
  )
}
