import { useRouter } from 'expo-router'
import { View } from 'react-native'

import { BrandMark } from '@/theme/components/BrandMark'
import { Button } from '@/theme/components/Button'
import { Screen } from '@/theme/components/Screen'
import { Text } from '@/theme/components/Text'

/** First-run introduction: what the app does, then into the Check tab. */
export function OnboardingScreen() {
  const router = useRouter()

  return (
    <Screen
      contentClassName="justify-center gap-6"
      edges={['top', 'bottom']}
      footer={
        <Button icon="xray" onPress={() => router.replace('/')}>
          Get started
        </Button>
      }
      scroll={false}
    >
      <BrandMark size={64} />
      <View className="gap-3">
        <Text tone="accent" variant="overline">
          Token X-ray
        </Text>
        <Text variant="display">A second opinion on any Solana token.</Text>
        <Text>
          Paste or scan a token and see its red flags in plain words: who controls it, the money behind it and who holds
          it.
        </Text>
      </View>
      <Text variant="caption">From public on-chain data. Not financial advice.</Text>
    </Screen>
  )
}
