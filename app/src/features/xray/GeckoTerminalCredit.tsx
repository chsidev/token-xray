import { Linking, Pressable } from 'react-native'

import { Icon } from '@/theme/components/Icon'
import { Text } from '@/theme/components/Text'
import { cx } from '@/theme/cx'
import { colors } from '@/theme/tokens'

const GECKOTERMINAL_URL = 'https://www.geckoterminal.com'

/**
 * The credit every screen showing CoinGecko on-chain data carries: "On-chain data powered by GeckoTerminal",
 * linked to geckoterminal.com.
 */
export function GeckoTerminalCredit({ className }: { className?: string }) {
  return (
    <Pressable
      accessibilityHint="Opens geckoterminal.com in your browser."
      accessibilityLabel="On-chain data powered by GeckoTerminal"
      accessibilityRole="link"
      className={cx(
        'min-h-11 flex-row items-center justify-center gap-1.5 self-center rounded-sm px-3 active:bg-surface-2',
        className,
      )}
      onPress={() => {
        Linking.openURL(GECKOTERMINAL_URL).catch(() => undefined)
      }}
    >
      <Text className="underline" tone="muted" variant="caption">
        On-chain data powered by GeckoTerminal
      </Text>
      <Icon color={colors.muted} name="external" size={12} />
    </Pressable>
  )
}
