import * as Clipboard from 'expo-clipboard'
import { useEffect, useState } from 'react'
import { AccessibilityInfo, Pressable, View } from 'react-native'

import { ellipsify } from '@/features/wallet/util/ellipsify'
import { Icon } from '@/theme/components/Icon'
import { Text } from '@/theme/components/Text'
import { colors, status } from '@/theme/tokens'

/** How long "Address copied" stays up. */
const CONFIRM_MS = 2000

/** The short address as a 44 px pill; a tap copies the full address and confirms it, aloud too. */
export function CopyAddressButton({ address }: { address: string }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) {
      return
    }
    const timer = setTimeout(() => setCopied(false), CONFIRM_MS)
    return () => clearTimeout(timer)
  }, [copied])

  async function copy() {
    try {
      await Clipboard.setStringAsync(address)
    } catch {
      return
    }
    setCopied(true)
    AccessibilityInfo.announceForAccessibility('Address copied')
  }

  return (
    <View className="flex-row items-center gap-3">
      <Pressable
        accessibilityHint="Copies the full token address."
        accessibilityLabel={`Copy address ${ellipsify(address)}`}
        accessibilityRole="button"
        className="h-11 flex-row items-center gap-2 rounded-full border border-line-3 bg-surface pl-3.5 pr-3 active:bg-surface-2"
        onPress={copy}
      >
        <Text tone="ink-2" variant="mono">
          {ellipsify(address)}
        </Text>
        <Icon
          color={copied ? status.green.fg : colors.muted}
          name={copied ? 'check' : 'copy'}
          size={16}
          strokeWidth={copied ? 2.6 : 2}
        />
      </Pressable>
      {/* Not a live region: the announcement above already says it, once. */}
      {copied ? (
        <Text tone="green" variant="caption">
          Address copied
        </Text>
      ) : null}
    </View>
  )
}
