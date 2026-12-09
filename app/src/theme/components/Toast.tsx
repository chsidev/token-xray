import { useStore } from '@nanostores/react'
import { useSegments } from 'expo-router'
import { useEffect } from 'react'
import { AccessibilityInfo, StyleSheet, View } from 'react-native'
import Animated, { FadeInDown, FadeInUp, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Icon } from '@/theme/components/Icon'
import { Text } from '@/theme/components/Text'
import { $toast, dismissToast } from '@/theme/toast'
import { toastPlacement } from '@/theme/toast-placement'
import { colors, motion, OVERLAY_SHADOW } from '@/theme/tokens'

/** How long a toast stays up, unless the person has asked Android for longer in its accessibility settings. */
const TOAST_MS = 4000

/**
 * Where `showToast()` messages appear. Mount it once, next to the root navigator. It sits above the tab bar on the
 * tab screens and under the top bar on stacked ones, so it never covers the button that raised it. The toast never
 * takes touches, and the live region it sits in makes TalkBack read it out when it appears.
 */
export function ToastHost() {
  const toast = useStore($toast)
  const insets = useSafeAreaInsets()
  const placement = toastPlacement(useSegments(), insets)
  const atTop = placement.edge === 'top'

  useEffect(() => {
    if (!toast) {
      return
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    let cancelled = false
    AccessibilityInfo.getRecommendedTimeoutMillis(TOAST_MS)
      .catch(() => TOAST_MS)
      .then((ms) => {
        if (!cancelled) {
          // Only ever longer: Android answers 0 when its accessibility service isn't available.
          timer = setTimeout(() => dismissToast(toast.id), Math.max(ms, TOAST_MS))
        }
      })
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [toast])

  return (
    <View
      className={atTop ? 'justify-start px-5' : 'justify-end px-5'}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, atTop ? { paddingTop: placement.offset } : { paddingBottom: placement.offset }]}
    >
      <View accessibilityLiveRegion="polite">
        {toast ? (
          <Animated.View
            accessibilityLabel={toast.message}
            accessible
            className="flex-row items-center gap-3 rounded-lg border border-line-3 bg-surface-2 px-4 py-3.5"
            // Comes in from the edge it sits on.
            entering={(atTop ? FadeInUp : FadeInDown).duration(motion.base)}
            exiting={FadeOut.duration(motion.fast)}
            key={toast.id}
            style={{ boxShadow: OVERLAY_SHADOW }}
          >
            <Icon color={colors.accent} name="info" size={20} />
            <Text className="flex-1" tone="ink" variant="callout">
              {toast.message}
            </Text>
          </Animated.View>
        ) : null}
      </View>
    </View>
  )
}
