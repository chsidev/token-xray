import type { XrayReport } from '@xray/shared'
import { View } from 'react-native'

import { CopyAddressButton } from '@/features/xray/CopyAddressButton'
import { PriceBlock } from '@/features/xray/PriceBlock'
import { TokenAvatar } from '@/features/xray/TokenAvatar'
import { Text } from '@/theme/components/Text'

/** Who the report is about: logo, name, symbol, price and 24 h change, and the address to copy. */
export function TokenHeader({ report }: { report: XrayReport }) {
  const { token } = report

  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-3">
        <TokenAvatar imageUrl={token.imageUrl} key={token.imageUrl} name={token.name} symbol={token.symbol} />
        <View className="flex-1 gap-0.5">
          <Text numberOfLines={2} variant="heading">
            {token.name || token.symbol || 'Unnamed token'}
          </Text>
          {token.symbol ? (
            <Text accessibilityLabel={`Symbol ${token.symbol}`} tone="faint" variant="mono">
              {token.symbol}
            </Text>
          ) : null}
        </View>
        <PriceBlock changePct={token.change24hPct} priceUsd={token.priceUsd} />
      </View>
      <CopyAddressButton address={report.address} />
    </View>
  )
}
