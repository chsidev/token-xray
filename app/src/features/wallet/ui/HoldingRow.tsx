import { plural } from '@xray/shared'
import { Pressable, Text as RNText, View } from 'react-native'

import type { HoldingRow } from '@/features/wallet/rank'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatAmount, valueLabel } from '@/features/wallet/wallet-copy'
import { TokenAvatar } from '@/features/xray/TokenAvatar'
import { Icon } from '@/theme/components/Icon'
import { StatusChip } from '@/theme/components/StatusChip'
import { Text } from '@/theme/components/Text'
import { cx } from '@/theme/cx'
import { spoken } from '@/theme/spoken'
import { colors, status } from '@/theme/tokens'

export const COULD_NOT_CHECK = "We couldn't check this."

export type HoldingRowProps = {
  /** Draws the hairline above every row but the first. */
  divider: boolean
  onPress: () => void
  row: HoldingRow
}

/**
 * One of the most valuable tokens, as its automatic check found it: red flags in a red chip, "No red flags" in a
 * plain one (a snapshot counts red flags only, so it is not a green "OK"), or "We couldn't check this."
 */
export function TopHoldingRow({ divider, onPress, row }: HoldingRowProps) {
  const short = ellipsify(row.mint, 4)
  const checked = row.check.state === 'checked' ? row.check : null
  const symbol = checked?.symbol.trim() || short
  const value = valueLabel(row)
  const amount = formatAmount(row.uiAmount)
  const flags = checked && checked.reds > 0 ? plural(checked.reds, 'red flag') : null
  const verdict = checked ? (flags ?? 'No red flags') : COULD_NOT_CHECK

  return (
    <Pressable
      accessibilityHint="Opens this token's X-ray."
      accessibilityLabel={spoken(symbol, verdict, `Worth ${value}, ${amount} held`)}
      accessibilityRole="button"
      className={cx(
        'min-h-18 flex-row items-center gap-3 px-4 py-3.5 active:bg-surface-2',
        divider && 'border-t border-line',
      )}
      onPress={onPress}
    >
      {checked ? (
        <TokenAvatar imageUrl={null} name={symbol} size={40} symbol={checked.symbol} />
      ) : (
        <View
          accessibilityElementsHidden
          className="size-10 items-center justify-center rounded-full border border-unknown-line bg-unknown-soft"
          importantForAccessibility="no-hide-descendants"
        >
          <Icon color={status.unknown.fg} name="question" size={18} strokeWidth={2.4} />
        </View>
      )}
      <View className="flex-1 gap-1.5">
        <View className="flex-row items-center gap-2">
          <Text className="shrink" numberOfLines={1} variant={checked ? 'headline' : 'mono'}>
            {symbol}
          </Text>
          <View className="flex-1" />
          {flags ? (
            <StatusChip label={flags} silent status="red" />
          ) : checked ? (
            <PlainChip label="No red flags" />
          ) : (
            <StatusChip silent status="unknown" />
          )}
        </View>
        {/* Wraps rather than cutting words off when the system text size is large. */}
        <View className="flex-row flex-wrap items-center gap-1.5">
          <Text tone="ink-2" variant="caption">
            {value}
          </Text>
          <Text variant="caption">·</Text>
          <Text className="shrink" numberOfLines={1} variant="caption">
            {`${amount} held`}
          </Text>
          {checked ? (
            <>
              <Text variant="caption">·</Text>
              <Text numberOfLines={1} tone="faint" variant="mono">
                {short}
              </Text>
            </>
          ) : null}
        </View>
        {checked ? null : <Text variant="caption">{COULD_NOT_CHECK}</Text>}
      </View>
    </Pressable>
  )
}

/** A token outside the most valuable few: not checked automatically, so it shows its short mint and value. */
export function OtherHoldingRow({ divider, onPress, row }: HoldingRowProps) {
  const short = ellipsify(row.mint, 4)
  const value = valueLabel(row)
  const amount = formatAmount(row.uiAmount)

  return (
    <Pressable
      accessibilityHint="Checks this token."
      accessibilityLabel={`Token ${short}. ${value}, ${amount} held. Not checked yet.`}
      accessibilityRole="button"
      className={cx(
        'min-h-15 flex-row items-center gap-3 py-2.5 pr-3 pl-4 active:bg-surface-2',
        divider && 'border-t border-line',
      )}
      onPress={onPress}
    >
      <View className="flex-1 gap-0.5">
        <Text numberOfLines={1} variant="mono">
          {short}
        </Text>
        <Text numberOfLines={1} variant="caption">
          {`${amount} held`}
        </Text>
      </View>
      <Text numberOfLines={1} tone={row.value === null ? 'faint' : 'ink-2'} variant="callout">
        {value}
      </Text>
      <Icon color={colors.faint} name="chevron" size={18} />
    </Pressable>
  )
}

/** A neutral tag: says something about a token without grading it. The row's own label already says it. */
function PlainChip({ label }: { label: string }) {
  return (
    <View
      accessibilityElementsHidden
      className="rounded-full border border-line-3 bg-surface-2 px-2.5 py-1"
      importantForAccessibility="no-hide-descendants"
    >
      <RNText className="font-body-bold text-caption text-ink-2" maxFontSizeMultiplier={1.6}>
        {label}
      </RNText>
    </View>
  )
}
