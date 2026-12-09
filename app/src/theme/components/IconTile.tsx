import { View } from 'react-native'

import { Icon, type IconName } from '@/theme/components/Icon'
import { cx } from '@/theme/cx'
import { colors } from '@/theme/tokens'

/** The rounded cyan-on-dark square that fronts empty states, entry tiles and explainers. */
export function IconTile({ className, icon, size = 'md' }: { className?: string; icon: IconName; size?: 'md' | 'lg' }) {
  return (
    <View
      className={cx(
        'items-center justify-center rounded-md bg-accent-soft',
        size === 'lg' ? 'size-14' : 'size-11',
        className,
      )}
    >
      <Icon color={colors.accent} name={icon} size={size === 'lg' ? 26 : 22} />
    </View>
  )
}
