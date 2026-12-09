import type { Account } from '@wallet-ui/react-native-kit'
import { useState } from 'react'
import { View } from 'react-native'

import { ellipsify } from '@/features/wallet/util/ellipsify'
import { Button } from '@/theme/components/Button'
import { Card } from '@/theme/components/Card'
import { StatusChip } from '@/theme/components/StatusChip'
import { Text } from '@/theme/components/Text'

export type WalletAccountCardProps = {
  account: Account
  onDisconnect: () => Promise<void>
}

export function WalletAccountCard({ account, onDisconnect }: WalletAccountCardProps) {
  const [isDisconnecting, setIsDisconnecting] = useState(false)
  const address = account.address.toString()

  async function handleDisconnect() {
    setIsDisconnecting(true)
    try {
      await onDisconnect()
    } finally {
      setIsDisconnecting(false)
    }
  }

  return (
    <Card padding="lg">
      <StatusChip label="Signed in" status="green" />
      <View className="gap-1">
        <Text variant="overline">{account.label ?? 'Wallet'}</Text>
        <Text accessibilityLabel={`Wallet address ${address}`} selectable variant="figure">
          {ellipsify(address)}
        </Text>
      </View>
      <Button
        accessibilityHint="Signs you out of Token X-ray on this phone."
        loading={isDisconnecting}
        onPress={() => void handleDisconnect()}
        size="md"
        variant="secondary"
      >
        Disconnect
      </Button>
    </Card>
  )
}
