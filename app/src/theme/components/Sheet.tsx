import type { ReactNode } from 'react'
import { Modal, Pressable, StyleSheet, View } from 'react-native'
import Animated, { Easing, SlideInDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { IconButton } from '@/theme/components/IconButton'
import { Text } from '@/theme/components/Text'
import { motion, SCRIM_OPACITY, space } from '@/theme/tokens'

export type SheetProps = {
  children: ReactNode
  /** One line under the title: why the sheet is open. */
  description?: string
  /** Called by the close button, a tap on the dimmed screen, and Android Back. */
  onClose: () => void
  title: string
  visible: boolean
}

/**
 * A panel that rises from the bottom over a dimmed screen. It is a modal window, so a screen reader stays inside
 * it until it closes; the close button, Back and a tap outside all close it.
 */
export function Sheet({ children, description, onClose, title, visible }: SheetProps) {
  const insets = useSafeAreaInsets()

  return (
    <Modal
      animationType="fade"
      navigationBarTranslucent
      onRequestClose={onClose}
      statusBarTranslucent
      transparent
      visible={visible}
    >
      <View className="flex-1 justify-end">
        {/* Screen-reader users close with the button or Back; the dimmed area is for fingers only. */}
        <Pressable
          accessible={false}
          className="bg-ground"
          importantForAccessibility="no"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { opacity: SCRIM_OPACITY }]}
        />
        <Animated.View
          className="gap-4 rounded-t-2xl border-x border-t border-line-2 bg-surface px-5 pt-2"
          entering={SlideInDown.duration(motion.slow).easing(Easing.out(Easing.cubic))}
          style={{ paddingBottom: insets.bottom + space[5] }}
        >
          <View className="h-1 w-10 self-center rounded-full bg-line-3" />
          <View className="flex-row items-start gap-3">
            <View className="flex-1 gap-1 pt-2">
              <Text variant="heading">{title}</Text>
              {description ? <Text variant="callout">{description}</Text> : null}
            </View>
            <IconButton className="-mr-2" icon="close" label="Close" onPress={onClose} />
          </View>
          {children}
        </Animated.View>
      </View>
    </Modal>
  )
}
