import { Pressable } from 'react-native'

import { Icon, type IconName } from '@/theme/components/Icon'
import { cx } from '@/theme/cx'
import { colors } from '@/theme/tokens'

export type IconButtonProps = {
  className?: string
  color?: string
  icon: IconName
  /** Required: an icon-only button is silent to a screen reader without it. */
  label: string
  onPress?: () => void
}

/** A 44 × 44 px icon-only button (back, close). */
export function IconButton({ className, color = colors.ink, icon, label, onPress }: IconButtonProps) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      className={cx('size-11 items-center justify-center rounded-full active:bg-surface-2', className)}
      hitSlop={4}
      onPress={onPress}
    >
      <Icon color={color} name={icon} size={22} />
    </Pressable>
  )
}
