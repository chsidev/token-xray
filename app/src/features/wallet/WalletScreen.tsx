import { View } from 'react-native'

import { useAuth } from '@/features/wallet/use-auth'
import { WalletAccountCard } from '@/features/wallet/ui/WalletAccountCard'
import { WalletSignInCard } from '@/features/wallet/ui/WalletSignInCard'
import { Screen } from '@/theme/components/Screen'
import { Text } from '@/theme/components/Text'

export function WalletScreen() {
  const auth = useAuth()

  return (
    <Screen>
      <View className="gap-2 pt-2">
        <Text variant="title">My wallet</Text>
        <Text>Check the tokens you already hold.</Text>
      </View>
      {auth.account ? (
        <WalletAccountCard account={auth.account} onDisconnect={auth.disconnect} />
      ) : (
        <WalletSignInCard error={auth.error} isSigningIn={auth.isSigningIn} onSignIn={() => void auth.signIn()} />
      )}
    </Screen>
  )
}
