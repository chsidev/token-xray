import { View } from 'react-native'

import type { WalletError } from '@/features/wallet/util/describe-wallet-error'
import { Button } from '@/theme/components/Button'
import { Card } from '@/theme/components/Card'
import { Icon } from '@/theme/components/Icon'
import { IconTile } from '@/theme/components/IconTile'
import { Notice } from '@/theme/components/Notice'
import { Text } from '@/theme/components/Text'
import { colors } from '@/theme/tokens'

export type WalletSignInCardProps = {
  error: WalletError | null
  isSigningIn: boolean
  onSignIn: () => void
}

export function WalletSignInCard({ error, isSigningIn, onSignIn }: WalletSignInCardProps) {
  return (
    <View className="gap-4">
      <Card padding="lg">
        <IconTile icon="wallet" />
        <View className="gap-2">
          <Text variant="heading">See the red flags in your wallet</Text>
          <Text>
            Sign in with your wallet app. Signing in only proves the wallet is yours. It cannot move your money.
          </Text>
        </View>
        <Button
          accessibilityHint="Opens your wallet app to approve the sign-in."
          icon="wallet"
          loading={isSigningIn}
          onPress={onSignIn}
        >
          {isSigningIn ? 'Waiting for your wallet app' : 'Connect wallet'}
        </Button>
      </Card>
      {error ? <Notice body={error.body} title={error.title} /> : null}
      <View accessible className="flex-row items-start gap-2.5 px-1">
        <View className="pt-0.5">
          <Icon color={colors.faint} name="lock" size={16} />
        </View>
        <Text className="flex-1" variant="caption">
          Token X-ray never asks for your recovery phrase and never asks you to approve a transaction.
        </Text>
      </View>
    </View>
  )
}
