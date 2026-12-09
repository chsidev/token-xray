import { isSolanaAddress } from '@xray/shared'
import { View } from 'react-native'

import { useGoBack } from '@/features/shell/use-go-back'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { Button } from '@/theme/components/Button'
import { Card } from '@/theme/components/Card'
import { EmptyState } from '@/theme/components/EmptyState'
import { IconTile } from '@/theme/components/IconTile'
import { Screen } from '@/theme/components/Screen'
import { StatusChip } from '@/theme/components/StatusChip'
import { Text } from '@/theme/components/Text'
import { TopBar } from '@/theme/components/TopBar'

/** The X-ray report for one token. This shell shows the address it was opened with; the report fills it in. */
export function ResultScreen({ address }: { address: string }) {
  const goBack = useGoBack()
  const isValid = isSolanaAddress(address)

  return (
    <Screen edges={['top', 'bottom']} header={<TopBar onAction={goBack} title="X-ray" />}>
      {isValid ? (
        <>
          <Card padding="lg">
            <View className="flex-row items-center gap-3">
              <IconTile icon="xray" />
              <View className="flex-1 gap-1">
                <Text variant="overline">Token address</Text>
                <Text variant="figure">{ellipsify(address)}</Text>
              </View>
            </View>
            <View className="rounded-sm border border-line bg-ground px-3 py-2.5">
              <Text accessibilityLabel={`Full address ${address}`} selectable variant="mono">
                {address}
              </Text>
            </View>
            <StatusChip label="Not checked yet" status="unknown" />
          </Card>
          <Text className="text-center" variant="caption">
            From public on-chain data. Not financial advice.
          </Text>
        </>
      ) : (
        <EmptyState
          actions={
            <Button onPress={goBack} variant="secondary">
              Go back
            </Button>
          }
          body="Token addresses are 32 to 44 letters and numbers. Check what you pasted or scanned and try again."
          icon="question"
          title="That isn't a Solana address"
        />
      )}
    </Screen>
  )
}
