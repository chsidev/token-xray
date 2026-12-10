import { useStore } from '@nanostores/react'
import { useSegments } from 'expo-router'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { AccessibilityInfo, AppState, StyleSheet, View } from 'react-native'
import Animated, { FadeInDown, FadeInUp, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'

import { Icon } from '@/theme/components/Icon'
import { Text } from '@/theme/components/Text'
import { $toast, dismissToast } from '@/theme/toast'
import { toastPlacement } from '@/theme/toast-placement'
import { TOAST_MS, toastClock, toastDuration, toastOnScreen } from '@/theme/toast-timing'
import { colors, motion, OVERLAY_SHADOW } from '@/theme/tokens'

/** If a toast's appearing animation never reports back, its time starts anyway this long after it appears. */
const APPEAR_FALLBACK_MS = motion.base + 1000

const subscribeAppState = (onChange: () => void) => {
  const subscription = AppState.addEventListener('change', onChange)
  return () => subscription.remove()
}
const appState = () => AppState.currentState

export type ToastHostProps = {
  /** True while the launch splash still covers the app. A toast waits for it, so none of its time passes unseen. */
  covered?: boolean
}

/**
 * Where `showToast()` messages appear. Mount it once, next to the root navigator. It sits above the tab bar on the
 * tab screens and under the top bar on stacked ones, so it never covers the button that raised it. The toast never
 * takes touches, and the live region it sits in makes TalkBack read it out when it appears.
 *
 * A toast appears only once the person can see the app: after the launch splash and while no other window (a
 * permission prompt) is in front. Its time starts when it has finished appearing on the UI thread, the same thread
 * that fades the splash out, so a slow phone still shows it for its whole time. A toast raised while the app is off
 * screen waits and shows when it is back. One whose time had started when the app left has been seen, so it goes
 * (see toastClock).
 */
export function ToastHost({ covered = false }: ToastHostProps) {
  const toast = useStore($toast)
  const insets = useSafeAreaInsets()
  const placement = toastPlacement(useSegments(), insets)
  const atTop = placement.edge === 'top'
  const onScreen = toastOnScreen({ appState: useSyncExternalStore(subscribeAppState, appState), splashDown: !covered })
  // The toast whose time has started.
  const [timedId, setTimedId] = useState<number | null>(null)
  const toastId = toast?.id ?? null
  const clock = toastClock({ onScreen, timedId, toastId })
  const shown = clock === 'appearing' || clock === 'running' ? toast : null
  const shownId = shown?.id ?? null
  const timing = clock === 'running'

  useEffect(() => {
    if (clock === 'dismiss' && toastId !== null) {
      dismissToast(toastId)
    }
  }, [clock, toastId])

  useEffect(() => {
    if (clock !== 'appearing' || shownId === null) {
      return
    }
    const fallback = setTimeout(() => setTimedId(shownId), APPEAR_FALLBACK_MS)
    return () => clearTimeout(fallback)
  }, [clock, shownId])

  useEffect(() => {
    if (!timing || shownId === null) {
      return
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    let cancelled = false
    AccessibilityInfo.getRecommendedTimeoutMillis(TOAST_MS)
      .catch(() => TOAST_MS)
      .then((ms) => {
        if (!cancelled) {
          timer = setTimeout(() => dismissToast(shownId), toastDuration(ms))
        }
      })
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [timing, shownId])

  return (
    <View
      className={atTop ? 'justify-start px-5' : 'justify-end px-5'}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, atTop ? { paddingTop: placement.offset } : { paddingBottom: placement.offset }]}
    >
      <View accessibilityLiveRegion="polite">
        {shown ? (
          <Animated.View
            accessibilityLabel={shown.message}
            accessible
            className="flex-row items-center gap-3 rounded-lg border border-line-3 bg-surface-2 px-4 py-3.5"
            // Comes in from the edge it sits on; its time starts once it is fully in.
            entering={(atTop ? FadeInUp : FadeInDown).duration(motion.base).withCallback((finished) => {
              'worklet'
              if (finished && shownId !== null) {
                scheduleOnRN(setTimedId, shownId)
              }
            })}
            exiting={FadeOut.duration(motion.fast)}
            key={shown.id}
            style={{ boxShadow: OVERLAY_SHADOW }}
          >
            <Icon color={colors.accent} name="info" size={20} />
            <Text className="flex-1" tone="ink" variant="callout">
              {shown.message}
            </Text>
          </Animated.View>
        ) : null}
      </View>
    </View>
  )
}
