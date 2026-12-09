import { CHECK_TITLES } from '@xray/shared'
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'

import { ellipsify } from '@/features/wallet/util/ellipsify'
import { SCAN_MIN_MS, ticksAt } from '@/features/xray/scan-progress'
import { BrandMark } from '@/theme/components/BrandMark'
import { Icon } from '@/theme/components/Icon'
import { Screen } from '@/theme/components/Screen'
import { Text } from '@/theme/components/Text'
import { colors, status } from '@/theme/tokens'

const FRAME_HEIGHT = 216
const LINE_HEIGHT = 2
const SWEEP_MS = 1400
/** How often the list catches up with the clock. */
const FRAME_MS = 50
// The glow is the accent at about 35 % alpha.
const GLOW = `0 0 16px 5px ${colors.accent}59`

type RowState = 'done' | 'current' | 'pending'

export type ScanningViewProps = {
  address: string
  /** True once the report (or an error) is in. */
  complete: boolean
  /** Called once the list has ticked off, `complete` is true and SCAN_MIN_MS has passed. */
  onDone: () => void
}

/**
 * The X-ray in progress: a scan line sweeps the address while the checks tick off. With reduce motion on, the
 * line holds still; the list still ticks, since that is a change of state rather than movement.
 */
export function ScanningView({ address, complete, onDone }: ScanningViewProps) {
  const total = CHECK_TITLES.length
  const [ticked, setTicked] = useState(0)
  // The loop below reads the latest props without restarting.
  const latest = useRef({ complete, onDone })
  useEffect(() => {
    latest.current = { complete, onDone }
  }, [complete, onDone])

  useEffect(() => {
    const startedAt = Date.now()
    let completedAt: number | null = null
    const timer = setInterval(() => {
      const now = Date.now()
      if (completedAt === null && latest.current.complete) {
        completedAt = now
      }
      const next = ticksAt(now, startedAt, completedAt, total)
      setTicked(next)
      if (completedAt !== null && next >= total && now - startedAt >= SCAN_MIN_MS) {
        clearInterval(timer)
        latest.current.onDone()
      }
    }, FRAME_MS)
    return () => clearInterval(timer)
  }, [total])

  return (
    <Screen contentClassName="gap-6" edges={['bottom']}>
      <ScanFrame address={address} />

      <View className="gap-2.5">
        <View className="flex-row items-baseline justify-between">
          <Text variant="heading">X-raying…</Text>
          <Text accessibilityLabel={`${ticked} of ${total} checks done`} tone="accent" variant="mono">
            {`${ticked}/${total}`}
          </Text>
        </View>
        <View
          accessibilityLabel="Checking the token"
          accessibilityRole="progressbar"
          accessibilityValue={{ max: total, min: 0, now: ticked }}
          className="h-1.5 overflow-hidden rounded-full bg-surface-2"
        >
          <View className="h-1.5 rounded-full bg-accent" style={{ width: `${(ticked / total) * 100}%` }} />
        </View>
      </View>

      <View>
        {CHECK_TITLES.map(({ id, title }, index) => (
          <ScanRow key={id} state={index < ticked ? 'done' : index === ticked ? 'current' : 'pending'} title={title} />
        ))}
      </View>
    </Screen>
  )
}

function ScanFrame({ address }: { address: string }) {
  const reduceMotion = useReducedMotion()
  const progress = useSharedValue(0.5)

  useEffect(() => {
    if (reduceMotion) {
      progress.value = 0.5
      return
    }
    progress.value = 0
    progress.value = withRepeat(withTiming(1, { duration: SWEEP_MS, easing: Easing.inOut(Easing.cubic) }), -1, true)
    return () => cancelAnimation(progress)
  }, [progress, reduceMotion])

  const lineStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: progress.value * (FRAME_HEIGHT - LINE_HEIGHT) }],
  }))

  return (
    <View
      accessibilityLabel={`Checking token ${ellipsify(address)}`}
      accessible
      className="items-center justify-center gap-3 overflow-hidden rounded-2xl border border-accent-line bg-chrome"
      style={{ height: FRAME_HEIGHT }}
    >
      {[0.25, 0.5, 0.75].map((at) => (
        <View className="absolute inset-x-0 h-px bg-line" key={at} style={{ top: FRAME_HEIGHT * at }} />
      ))}
      <BrandMark size={52} />
      <View className="items-center gap-1">
        <Text variant="overline">Solana token</Text>
        <Text variant="figure">{ellipsify(address)}</Text>
      </View>
      <Animated.View
        style={[
          {
            backgroundColor: colors.accent,
            boxShadow: GLOW,
            height: LINE_HEIGHT,
            left: 0,
            position: 'absolute',
            right: 0,
            top: 0,
          },
          lineStyle,
        ]}
      />
    </View>
  )
}

const rowLabel: Record<RowState, string> = { current: 'checking now', done: 'done', pending: 'waiting' }

function ScanRow({ state, title }: { state: RowState; title: string }) {
  return (
    <View accessibilityLabel={`${title}, ${rowLabel[state]}`} accessible className="h-8 flex-row items-center gap-3">
      <View className="size-5 items-center justify-center">
        {state === 'done' ? (
          <Icon color={status.green.fg} name="check" size={16} strokeWidth={2.4} />
        ) : state === 'current' ? (
          // Plain views, not SVG: these markers change with every tick, and a churning SVG circle is where the
          // one react-native-svg crash on record happened (see the Task 10A report).
          <View className="size-3.5 items-center justify-center rounded-full border-2 border-accent">
            <View className="size-[5px] rounded-full bg-accent" />
          </View>
        ) : (
          <View className="size-[13px] rounded-full border-2 border-line-3" />
        )}
      </View>
      <Text
        className="flex-1"
        numberOfLines={1}
        tone={state === 'current' ? 'accent' : state === 'done' ? 'muted' : 'faint'}
        variant="callout"
      >
        {title}
      </Text>
    </View>
  )
}
