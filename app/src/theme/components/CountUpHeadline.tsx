import { StyleSheet, View } from 'react-native'

import { Text, type TextTone } from '@/theme/components/Text'
import { useCountUp } from '@/theme/use-count-up'

export type CountUpHeadlineProps = {
  tone: TextTone
  value: number
  /** The words after the count, for the number on screen: "red flag" at 1, "red flags" from 2. */
  words: (shown: number) => string
  /** The words' type: the result hero's title, or My wallet's smaller heading. */
  variant: 'heading' | 'title'
}

// Lifts each words type onto the numeral's baseline.
const wordsLift = { heading: 'flex-1 pb-2', title: 'flex-1 pb-1.5' } as const

/**
 * A count in the big numeral type that climbs to its value when it first appears, with its words beside it. The
 * words follow the number on screen, so a climb to "3 red flags" never reads "1 red flags" on the way. The final
 * number, invisible, holds the space, so the words never shift while it counts. Read it out through its parent's
 * label.
 */
export function CountUpHeadline({ tone, value, variant, words }: CountUpHeadlineProps) {
  const shown = useCountUp(value)

  return (
    <View className="flex-row items-end gap-3">
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={styles.hidden} tone={tone} variant="numeral">
          {String(value)}
        </Text>
        <Text style={StyleSheet.absoluteFill} tone={tone} variant="numeral">
          {String(shown)}
        </Text>
      </View>
      <Text className={wordsLift[variant]} variant={variant}>
        {words(shown)}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({ hidden: { opacity: 0 } })
