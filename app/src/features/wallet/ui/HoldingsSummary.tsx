import { View } from 'react-native'

import { flaggedWords, type Perspective, type Summary } from '@/features/wallet/wallet-copy'
import { Button } from '@/theme/components/Button'
import { Card } from '@/theme/components/Card'
import { CountUpHeadline } from '@/theme/components/CountUpHeadline'
import { Icon } from '@/theme/components/Icon'
import { Text } from '@/theme/components/Text'
import { cx } from '@/theme/cx'
import { colors, status } from '@/theme/tokens'

// "No red flags" is accent, not green: the snapshot behind it counts red flags only.
const glyph = {
  neutral: { color: colors.accent, container: 'border-accent-line bg-accent-soft', icon: 'xray' },
  unknown: { color: status.unknown.fg, container: 'border-unknown-line bg-unknown-soft', icon: 'question' },
} as const

export type HoldingsSummaryProps = {
  onRetry: () => void
  /** Whose wallet: picks "of your tokens" or "of these tokens" for each number the count shows. */
  perspective: Perspective
  retrying: boolean
  summary: Summary
}

/** The answer first, over the wallet's most valuable tokens: how many have red flags, in big type. */
export function HoldingsSummary({ onRetry, perspective, retrying, summary }: HoldingsSummaryProps) {
  const look = summary.tone === 'red' ? null : glyph[summary.tone]

  return (
    <Card padding="lg" tone={summary.tone === 'neutral' ? 'default' : summary.tone}>
      <View
        accessibilityLabel={`${summary.headline}. ${summary.body}`}
        accessibilityLiveRegion="polite"
        accessibilityRole="header"
        accessible
        className="gap-2"
      >
        {summary.count !== null && summary.words !== null ? (
          <CountUpHeadline
            tone="red"
            value={summary.count}
            variant="heading"
            words={(shown) => flaggedWords(shown, perspective)}
          />
        ) : (
          <View className="flex-row items-center gap-3">
            {look ? (
              <View className={cx('size-11 items-center justify-center rounded-full border', look.container)}>
                <Icon color={look.color} name={look.icon} size={20} strokeWidth={2.4} />
              </View>
            ) : null}
            <Text className="flex-1" variant="heading">
              {summary.headline}
            </Text>
          </View>
        )}
        <Text tone="ink-2" variant="callout">
          {summary.body}
        </Text>
      </View>
      {summary.retry ? (
        <Button icon="xray" loading={retrying} onPress={onRetry} size="md" variant="secondary">
          Retry
        </Button>
      ) : null}
      <Text variant="caption">From public on-chain data. Not financial advice.</Text>
    </Card>
  )
}
