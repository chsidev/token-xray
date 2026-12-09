import Svg, { Circle, Path } from 'react-native-svg'

import { BRAND_MARK } from '@/theme/brand-mark'
import { colors } from '@/theme/tokens'

const { box, lens, lines, strokeWidth } = BRAND_MARK

/** The X-ray mark: a lens with three scan lines. Decorative; the wordmark next to it carries the name. */
export function BrandMark({ color = colors.accent, size = 30 }: { color?: string; size?: number }) {
  return (
    <Svg
      accessibilityElementsHidden
      height={size}
      importantForAccessibility="no-hide-descendants"
      viewBox={`0 0 ${box} ${box}`}
      width={size}
    >
      <Circle cx={lens.cx} cy={lens.cy} fill="none" r={lens.r} stroke={color} strokeWidth={strokeWidth} />
      <Path d={lines} stroke={color} strokeLinecap="round" strokeWidth={strokeWidth} />
    </Svg>
  )
}
