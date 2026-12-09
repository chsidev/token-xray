import type { PropsWithChildren, ReactNode } from 'react'
import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { cx } from '@/theme/cx'
import { space } from '@/theme/tokens'

type Edge = 'top' | 'bottom'

export type ScreenProps = PropsWithChildren<{
  /** Layout for the content column (gap, alignment). Horizontal padding is fixed at 20 px. */
  contentClassName?: string
  /** Changing it starts the content again from the top (e.g. the next step of a flow); header and footer stay. */
  contentKey?: string | number
  /** Safe-area edges this screen pads. Tab screens leave the bottom edge to the tab bar. */
  edges?: readonly Edge[]
  /** Pinned under the content, above the bottom inset: a screen's main action. */
  footer?: ReactNode
  /** Pinned above the content, e.g. a <TopBar>. */
  header?: ReactNode
  /** Scrolls by default; pass false for screens that lay out a fixed frame. */
  scroll?: boolean
}>

export function Screen({
  children,
  contentClassName,
  contentKey,
  edges = ['top'],
  footer,
  header,
  scroll = true,
}: ScreenProps) {
  const insets = useSafeAreaInsets()
  const top = edges.includes('top') ? insets.top : 0
  const bottom = edges.includes('bottom') ? insets.bottom : 0
  const contentBottom = footer ? space[4] : bottom + space[8]
  const content = cx('gap-5 px-5 pt-4', contentClassName)

  return (
    <View className="flex-1 bg-ground" style={{ paddingTop: top }}>
      {header}
      {scroll ? (
        <ScrollView
          className="flex-1"
          key={contentKey}
          contentContainerClassName={content}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: contentBottom }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View className={cx('flex-1', content)} key={contentKey} style={{ paddingBottom: contentBottom }}>
          {children}
        </View>
      )}
      {footer ? (
        <View className="gap-3 px-5 pt-2" style={{ paddingBottom: bottom + space[4] }}>
          {footer}
        </View>
      ) : null}
    </View>
  )
}
