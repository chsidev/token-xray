import type { Account } from '@wallet-ui/react-native-kit'
import { useState } from 'react'
import { View } from 'react-native'

import { useGetPrimarySkrDomain } from '@/features/wallet/data-access/use-get-primary-skr-domain'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { WalletPill } from '@/features/wallet/ui/WalletPill'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { Button } from '@/theme/components/Button'
import { Card } from '@/theme/components/Card'
import { Text } from '@/theme/components/Text'

export type WalletAccountCardProps = {
  account: Account
  onDisconnect: () => Promise<void>
}

/** The signed-in wallet: its .skr name and Seeker badge when the wallet has them, its address, and Disconnect. */
export function WalletAccountCard({ account, onDisconnect }: WalletAccountCardProps) {
  const [isDisconnecting, setIsDisconnecting] = useState(false)
  const address = account.address.toString()
  const skrName = useGetPrimarySkrDomain(account.address).data ?? null
  const isSeeker = useHasSeekerGenesisToken(account.address).data === true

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
      <View className="flex-row flex-wrap gap-2">
        <WalletPill icon="wallet" label="Signed in" />
        {isSeeker ? <WalletPill icon="check" label="Seeker" /> : null}
      </View>
      <View className="gap-1">
        <Text variant="overline">{account.label ?? 'Wallet'}</Text>
        {skrName ? (
          <Text selectable variant="figure">
            {skrName}
          </Text>
        ) : null}
        <Text
          accessibilityLabel={`Wallet address ${address}`}
          selectable
          tone={skrName ? 'muted' : undefined}
          variant={skrName ? 'mono' : 'figure'}
        >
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
