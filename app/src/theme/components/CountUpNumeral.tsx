import { StyleSheet, View } from 'react-native'

import { Text, type TextTone } from '@/theme/components/Text'
import { useCountUp } from '@/theme/use-count-up'

/**
 * A count in the big numeral type that climbs to its value when it first appears. The final number, invisible,
 * holds the space, so the words beside it never shift while it counts. Read it out through its parent's label.
 */
export function CountUpNumeral({ tone, value }: { tone: TextTone; value: number }) {
  const shown = useCountUp(value)

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={styles.hidden} tone={tone} variant="numeral">
        {String(value)}
      </Text>
      <Text style={StyleSheet.absoluteFill} tone={tone} variant="numeral">
        {String(shown)}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({ hidden: { opacity: 0 } })
