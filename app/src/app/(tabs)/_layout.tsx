import { useStore } from '@nanostores/react'
import { Redirect } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'

import { onboarding } from '@/features/onboarding/onboarding'
import { TabBar } from '@/features/shell/TabBar'
import { Icon } from '@/theme/components/Icon'
import { colors } from '@/theme/tokens'

export default function TabsLayout() {
  // First normal launch: onboarding replaces the tabs. A share or alert that started the app skips it (R84).
  const showOnboarding = useStore(onboarding.$show)
  if (showOnboarding) {
    return <Redirect href="/onboarding" />
  }

  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.ground } }}
      tabBar={(props) => <TabBar {...props} />}
    >
      <Tabs.Screen
        name="index"
        options={{ tabBarIcon: ({ color }) => <Icon color={String(color)} name="search" />, title: 'Check' }}
      />
      <Tabs.Screen
        name="watchlist"
        options={{ tabBarIcon: ({ color }) => <Icon color={String(color)} name="bell" />, title: 'Watchlist' }}
      />
      <Tabs.Screen
        name="wallet"
        options={{ tabBarIcon: ({ color }) => <Icon color={String(color)} name="wallet" />, title: 'My wallet' }}
      />
    </Tabs>
  )
}
