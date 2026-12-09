import type { BottomTabBarProps } from 'expo-router/js-tabs'
import { Pressable, Text as RNText, View } from 'react-native'

import { cx } from '@/theme/cx'
import { colors, TAB_BAR_HEIGHT } from '@/theme/tokens'

/**
 * Our tab bar: icon over label, a short cyan bar marking the active tab, no template chrome.
 * Each tab's icon comes from its `tabBarIcon` option and its label from `title`.
 */
export function TabBar({ descriptors, emitter, insets, navigateToTab, state }: BottomTabBarProps) {
  return (
    <View
      accessibilityRole="tablist"
      className="flex-row border-t border-line-chrome bg-chrome"
      style={{ paddingBottom: insets.bottom }}
    >
      {state.routes.map((route, index) => {
        const descriptor = descriptors[route.key]
        if (!descriptor) {
          return null
        }
        const { options } = descriptor
        const focused = index === state.index
        const color = focused ? colors.accent : colors.faint
        const label = options.title ?? route.name

        function onPress() {
          const event = emitter.emit({ canPreventDefault: true, target: route.key, type: 'tabPress' })
          if (!focused && !event.defaultPrevented) {
            navigateToTab(route.key)
          }
        }

        return (
          <Pressable
            accessibilityLabel={label}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            className="flex-1 items-center justify-center gap-1.5 active:bg-surface"
            key={route.key}
            onLongPress={() => emitter.emit({ target: route.key, type: 'tabLongPress' })}
            onPress={onPress}
            style={{ height: TAB_BAR_HEIGHT }}
          >
            <View
              className={cx('absolute top-0 h-[3px] w-7 rounded-b-[3px]', focused ? 'bg-accent' : 'bg-transparent')}
            />
            {options.tabBarIcon?.({ color, focused, size: 22 })}
            <RNText
              className={cx('font-body-semibold text-caption', focused ? 'text-accent' : 'text-faint')}
              maxFontSizeMultiplier={1.3}
              numberOfLines={1}
            >
              {label}
            </RNText>
          </Pressable>
        )
      })}
    </View>
  )
}
