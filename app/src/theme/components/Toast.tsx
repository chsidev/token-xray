import { useStore } from '@nanostores/react'
import { useEffect } from 'react'
import { AccessibilityInfo, StyleSheet, View } from 'react-native'
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Icon } from '@/theme/components/Icon'
import { Text } from '@/theme/components/Text'
import { $toast, dismissToast } from '@/theme/toast'
import { colors, motion, OVERLAY_SHADOW, space } from '@/theme/tokens'

/** How long a toast stays up, unless the person has asked Android for longer in its accessibility settings. */
const TOAST_MS = 4000
/** Clears the 64 px tab bar, so the toast never covers a tab. */
const ABOVE_TAB_BAR = 64 + space[4]

/**
 * Where `showToast()` messages appear. Mount it once, above the navigator. The toast never takes touches, and the
 * live region it sits in makes TalkBack read it out when it appears.
 */
export function ToastHost() {
  const toast = useStore($toast)
  const insets = useSafeAreaInsets()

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
      className="justify-end px-5"
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { paddingBottom: insets.bottom + ABOVE_TAB_BAR }]}
    >
      <View accessibilityLiveRegion="polite">
        {toast ? (
          <Animated.View
            accessibilityLabel={toast.message}
            accessible
            className="flex-row items-center gap-3 rounded-lg border border-line-3 bg-surface-2 px-4 py-3.5"
            entering={FadeInDown.duration(motion.base)}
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
