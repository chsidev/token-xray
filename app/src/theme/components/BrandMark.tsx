import Svg, { Circle, Path } from 'react-native-svg'

import { colors } from '@/theme/tokens'

/** The X-ray mark: a lens with three scan lines. Decorative; the wordmark next to it carries the name. */
export function BrandMark({ color = colors.accent, size = 30 }: { color?: string; size?: number }) {
  return (
    <Svg
      accessibilityElementsHidden
      height={size}
      importantForAccessibility="no-hide-descendants"
      viewBox="0 0 30 30"
      width={size}
    >
      <Circle cx={15} cy={15} fill="none" r={12.5} stroke={color} strokeWidth={2} />
      <Path d="M8 11.5h14M6 15h18M8 18.5h14" stroke={color} strokeLinecap="round" strokeWidth={2} />
    </Svg>
  )
}
