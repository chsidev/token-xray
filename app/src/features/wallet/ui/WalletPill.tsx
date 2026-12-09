import { Text as RNText, View } from 'react-native'

import { Icon, type IconName } from '@/theme/components/Icon'
import { colors } from '@/theme/tokens'

/**
 * A small accent tag for the wallet itself ("Signed in", "Seeker"). Deliberately not a StatusChip: green there
 * means a token checked out OK, and being signed in says nothing about any token.
 */
export function WalletPill({ icon, label }: { icon: IconName; label: string }) {
  return (
    <View
      accessibilityLabel={label}
      accessible
      className="flex-row items-center gap-1.5 self-start rounded-full border border-accent-line bg-accent-soft px-2.5 py-1"
    >
      <Icon color={colors.accent} name={icon} size={12} strokeWidth={2.6} />
      <RNText className="font-body-bold text-caption text-accent" maxFontSizeMultiplier={1.6}>
        {label}
      </RNText>
    </View>
  )
}
