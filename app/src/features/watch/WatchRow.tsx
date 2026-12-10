import { formatUsd, plural } from '@xray/shared'
import { Pressable, View } from 'react-native'

import { checkedAgo } from '@/features/input/recent'
import { tokenLabel, type WatchEntry } from '@/features/watch/store'
import { TokenAvatar } from '@/features/xray/TokenAvatar'
import { IconButton } from '@/theme/components/IconButton'
import { StatusChip } from '@/theme/components/StatusChip'
import { Text } from '@/theme/components/Text'
import { cx } from '@/theme/cx'
import { colors } from '@/theme/tokens'

export type WatchRowProps = {
  /** Draws the hairline above every row but the first. */
  divider: boolean
  entry: WatchEntry
  now: Date
  onOpen: () => void
  onRemove: () => void
}

/**
 * One watched token, as its last full check found it (or waiting for the first one). A tap opens its X-ray; the
 * cross stops watching it.
 */
export function WatchRow({ divider, entry, now, onOpen, onRemove }: WatchRowProps) {
  const { last } = entry
  const label = tokenLabel(entry)
  const name = entry.name.trim() || 'Unnamed token'
  const flags = last !== null && last.reds > 0 ? plural(last.reds, 'red flag') : null
  const reserve = last?.totalReserveUsd ?? null
  const liquidity = reserve === null ? 'Liquidity unknown' : `Liquidity ${formatUsd(reserve)}`
  const checked = last === null ? 'Not checked yet' : `Checked ${checkedAgo(last.at, now)}`
  const spoken = [`${label}, ${name}`, flags, liquidity, checked].filter(Boolean).join('. ')

  return (
    <View className={cx('flex-row items-center', divider && 'border-t border-line')}>
      <Pressable
        accessibilityHint="Opens this token's X-ray."
        accessibilityLabel={`${spoken}.`}
        accessibilityRole="button"
        className="min-h-18 flex-1 flex-row items-center gap-3 py-3.5 pr-2 pl-4 active:bg-surface-2"
        onPress={onOpen}
      >
        <TokenAvatar imageUrl={null} name={name} size={40} symbol={entry.symbol} />
        <View className="flex-1 gap-1">
          <View className="flex-row items-center gap-2">
            <Text className="shrink" numberOfLines={1} variant="headline">
              {label}
            </Text>
            <View className="flex-1" />
            {flags ? <StatusChip label={flags} silent status="red" /> : null}
          </View>
          {/* Wraps rather than cutting words off when the system text size is large. */}
          <View className="flex-row flex-wrap items-center gap-1.5">
            <Text className="shrink" numberOfLines={1} variant="caption">
              {name}
            </Text>
            <Text variant="caption">·</Text>
            <Text tone="muted" variant="caption">
              {liquidity}
            </Text>
          </View>
          <Text variant="caption">{checked}</Text>
        </View>
      </Pressable>
      <IconButton
        className="mr-2"
        color={colors.muted}
        icon="close"
        label={`Stop watching ${label}`}
        onPress={onRemove}
      />
    </View>
  )
}
