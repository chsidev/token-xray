import { Pressable, View } from 'react-native'

import { checkedAgo, recentSummary, type RecentEntry } from '@/features/input/recent'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { TokenAvatar } from '@/features/xray/TokenAvatar'
import { StatusChip } from '@/theme/components/StatusChip'
import { Text } from '@/theme/components/Text'
import { cx } from '@/theme/cx'

export type RecentRowProps = {
  entry: RecentEntry
  /** Draws the hairline above every row but the first. */
  divider: boolean
  now: Date
  onPress: () => void
}

/** One recent check: the token, what its X-ray found, and when. A tap opens it again. */
export function RecentRow({ divider, entry, now, onPress }: RecentRowProps) {
  const short = ellipsify(entry.address, 4)
  const symbol = entry.symbol.trim() || short
  const name = entry.name.trim() || 'Unnamed token'
  const summary = recentSummary(entry)
  const ago = checkedAgo(entry.at, now)

  return (
    <Pressable
      accessibilityHint="Opens this token's X-ray."
      accessibilityLabel={`${symbol}, ${name}. ${summary}. Checked ${ago}.`}
      accessibilityRole="button"
      className={cx(
        'min-h-18 flex-row items-center gap-3 px-4 py-3.5 active:bg-surface-2',
        divider && 'border-t border-line',
      )}
      onPress={onPress}
    >
      <TokenAvatar imageUrl={null} name={name} size={40} symbol={entry.symbol} />
      <View className="flex-1 gap-1.5">
        <View className="flex-row items-center gap-2">
          <Text className="shrink" numberOfLines={1} variant="headline">
            {symbol}
          </Text>
          <View className="flex-1" />
          <StatusChip label={summary} silent status={entry.tone} />
        </View>
        {/* Wraps rather than squeezing the name away when the system text size is large. */}
        <View className="flex-row flex-wrap items-center gap-1.5">
          <Text className="shrink" numberOfLines={1} variant="caption">
            {name}
          </Text>
          <Text variant="caption">·</Text>
          <Text tone="faint" variant="mono">
            {short}
          </Text>
          <Text className="ml-auto" variant="caption">
            {ago}
          </Text>
        </View>
      </View>
    </Pressable>
  )
}
