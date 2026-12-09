import { Tabs } from 'expo-router/js-tabs'

import { TabBar } from '@/features/shell/TabBar'
import { Icon } from '@/theme/components/Icon'
import { colors } from '@/theme/tokens'

export default function TabsLayout() {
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
