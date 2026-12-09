import { Image } from 'expo-image'
import { useState } from 'react'
import { Text as RNText, StyleSheet, View } from 'react-native'

import { cx } from '@/theme/cx'
import { motion } from '@/theme/tokens'

export type TokenAvatarProps = {
  imageUrl: string | null
  name: string
  /** Edge length in px. */
  size?: number
  symbol: string
}

/** First two letters of the symbol (else the name), so "USDC" shows "US" while its logo loads or if it fails. */
export function initialsFor(symbol: string, name: string): string {
  // Array.from keeps an emoji or other astral character whole.
  const clean = (text: string) => Array.from(text.replace(/[\s$._-]/g, ''))
  const letters = clean(symbol).length > 0 ? clean(symbol) : clean(name)
  return letters.slice(0, 2).join('').toUpperCase() || '?'
}

/** The token's logo in a circle, with its initials on a tinted circle until the logo arrives or if it can't. */
export function TokenAvatar({ imageUrl, name, size = 52, symbol }: TokenAvatarProps) {
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>('loading')
  const showImage = imageUrl !== null && state !== 'failed'
  const showInitials = !showImage || state !== 'loaded'

  return (
    <View
      accessibilityElementsHidden
      className={cx(
        'items-center justify-center overflow-hidden rounded-full',
        showInitials ? 'bg-accent-soft' : 'bg-surface-2',
      )}
      importantForAccessibility="no-hide-descendants"
      style={{ height: size, width: size }}
    >
      {showInitials ? (
        <RNText
          className="font-display text-accent"
          maxFontSizeMultiplier={1}
          style={{ fontSize: Math.round(size * 0.34) }}
        >
          {initialsFor(symbol, name)}
        </RNText>
      ) : null}
      {showImage ? (
        <Image
          contentFit="cover"
          onError={() => setState('failed')}
          onLoad={() => setState('loaded')}
          source={{ uri: imageUrl }}
          style={StyleSheet.absoluteFill}
          transition={motion.fast}
        />
      ) : null}
    </View>
  )
}
