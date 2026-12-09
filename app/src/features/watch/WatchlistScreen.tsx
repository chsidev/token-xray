import { useRouter } from 'expo-router'
import { View } from 'react-native'

import { Button } from '@/theme/components/Button'
import { EmptyState } from '@/theme/components/EmptyState'
import { Screen } from '@/theme/components/Screen'
import { Text } from '@/theme/components/Text'

export function WatchlistScreen() {
  const router = useRouter()

  return (
    <Screen>
      <View className="gap-2 pt-2">
        <Text variant="title">Watchlist</Text>
        <Text>Keep an eye on the tokens you care about.</Text>
      </View>
      <EmptyState
        actions={
          <Button icon="search" onPress={() => router.navigate('/')} variant="secondary">
            Check a token
          </Button>
        }
        body="Open a check and tap Watch to follow a token. Watched tokens show up here."
        icon="bell"
        title="No tokens watched yet"
      />
    </Screen>
  )
}
