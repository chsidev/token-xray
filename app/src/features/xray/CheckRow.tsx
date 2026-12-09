import type { Check } from '@xray/shared'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated'

import { Icon } from '@/theme/components/Icon'
import { StatusChip } from '@/theme/components/StatusChip'
import { Text } from '@/theme/components/Text'
import { listEntering } from '@/theme/entering'
import { spoken } from '@/theme/spoken'
import { colors, motion, status as statusTokens } from '@/theme/tokens'

/** Shared's "no value" mark, said in words where there is room for them. */
const NO_VALUE = '—'

/**
 * One check: its status, the question and the plain answer. A tap opens the number behind it and its source.
 * `index` is its place in the list, for the staggered entrance.
 */
export function CheckRow({ check, index }: { check: Check; index: number }) {
  const [open, setOpen] = useState(false)
  const value = check.value === NO_VALUE ? 'No data' : check.value
  const summary = spoken(statusTokens[check.status].label, check.title, check.sentence)

  return (
    <Animated.View entering={listEntering(index)} layout={LinearTransition.duration(motion.base)}>
      <Pressable
        accessibilityHint={open ? 'Hides the details.' : 'Shows the number and where it came from.'}
        accessibilityLabel={open ? spoken(summary, `Result: ${value}`, `Source: ${check.source}`) : summary}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        className="gap-2 rounded-lg border border-line bg-surface p-4 active:bg-surface-2"
        onPress={() => setOpen((was) => !was)}
      >
        <View className="flex-row items-start gap-3">
          <Text className="flex-1" variant="headline">
            {check.title}
          </Text>
          <StatusChip silent status={check.status} />
        </View>
        <View className="flex-row items-end gap-3">
          <Text className="flex-1" variant="callout">
            {check.sentence}
          </Text>
          <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
            <Icon color={colors.faint} name="chevron" size={16} />
          </View>
        </View>
        {open ? (
          <Animated.View entering={FadeIn.duration(motion.fast)}>
            <View className="mt-1 gap-1.5 rounded-sm border border-line bg-ground px-3 py-2.5">
              <Detail label="Result" value={value} />
              <Detail label="Source" value={check.source} />
            </View>
          </Animated.View>
        ) : null}
      </Pressable>
    </Animated.View>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-baseline gap-3">
      <Text className="w-14" variant="caption">
        {label}
      </Text>
      <Text className="flex-1" tone="ink" variant="mono">
        {value}
      </Text>
    </View>
  )
}
