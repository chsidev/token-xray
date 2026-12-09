import { Pressable, View } from 'react-native'

import { Icon, type IconName } from '@/theme/components/Icon'
import { IconTile } from '@/theme/components/IconTile'
import { Text } from '@/theme/components/Text'
import { cx } from '@/theme/cx'
import { colors } from '@/theme/tokens'

export type ActionRowProps = {
  accessibilityHint?: string
  className?: string
  icon: IconName
  onPress: () => void
  subtitle?: string
  title: string
}

/** A full-width tappable row: icon tile, title and subtitle, chevron. At least 68 px tall. */
export function ActionRow({ accessibilityHint, className, icon, onPress, subtitle, title }: ActionRowProps) {
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      accessibilityRole="button"
      className={cx(
        'min-h-17 flex-row items-center gap-3.5 rounded-lg border border-line bg-surface px-4 py-3 active:bg-surface-2',
        className,
      )}
      onPress={onPress}
    >
      <IconTile icon={icon} />
      <View className="flex-1 gap-0.5">
        <Text variant="headline">{title}</Text>
        {subtitle ? <Text variant="caption">{subtitle}</Text> : null}
      </View>
      <Icon color={colors.faint} name="chevron" size={18} />
    </Pressable>
  )
}
