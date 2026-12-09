import { formatPct, formatUsd } from '@xray/shared'
import { Text as RNText, View } from 'react-native'

import { Icon } from '@/theme/components/Icon'
import { Text } from '@/theme/components/Text'
import { status } from '@/theme/tokens'

type Direction = 'up' | 'down' | 'flat'

/** Direction as shown: a change that rounds to 0.0% is flat, so the arrow never contradicts the number. */
function directionOf(changePct: number): Direction {
  if (formatPct(Math.abs(changePct)) === formatPct(0)) {
    return 'flat'
  }
  return changePct > 0 ? 'up' : 'down'
}

const look = {
  down: { color: status.red.fg, sign: '−', tone: 'red', word: 'Down' },
  flat: { color: status.unknown.fg, sign: '', tone: 'muted', word: 'Unchanged' },
  up: { color: status.green.fg, sign: '+', tone: 'green', word: 'Up' },
} as const

/** Price and its 24 h change. The change carries a sign and an arrow as well as a colour. */
export function PriceBlock({ changePct, priceUsd }: { changePct: number | null; priceUsd: number | null }) {
  const hasChange = changePct !== null && Number.isFinite(changePct)
  if (priceUsd === null && !hasChange) {
    return null
  }

  const price = formatUsd(priceUsd)
  const direction = hasChange ? directionOf(changePct) : 'flat'
  const { color, sign, tone, word } = look[direction]
  const size = hasChange ? formatPct(Math.abs(changePct)) : null
  const change = size === null ? null : `${sign}${size}`
  const spoken = size === null ? null : `${word}${direction === 'flat' ? '' : ` ${size}`} in 24 hours`
  const label = [priceUsd === null ? 'No price' : `Price ${price}`, spoken].filter(Boolean).join('. ')

  return (
    <View accessibilityLabel={label} accessible className="items-end gap-1">
      <RNText className="font-mono-semibold text-body text-ink" maxFontSizeMultiplier={1.6}>
        {price}
      </RNText>
      {change === null ? null : (
        <View className="flex-row items-center gap-1">
          {direction === 'flat' ? null : <Icon color={color} name={direction} size={12} strokeWidth={2.6} />}
          <Text tone={tone} variant="caption">
            {`${change} 24h`}
          </Text>
        </View>
      )}
    </View>
  )
}
