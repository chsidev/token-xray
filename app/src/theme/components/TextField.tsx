import { useState, type ReactNode } from 'react'
import { TextInput, View, type TextInputProps } from 'react-native'

import { Icon } from '@/theme/components/Icon'
import { Text } from '@/theme/components/Text'
import { cx } from '@/theme/cx'
import { colors, status } from '@/theme/tokens'

export type TextFieldProps = Omit<TextInputProps, 'className' | 'style'> & {
  /** Shown under the field with an alert glyph; replaces the hint. Yellow, because red is kept for red flags. */
  error?: string | null
  hint?: string
  label: string
  /** Set the value in JetBrains Mono, for addresses. */
  mono?: boolean
  /** Inside the field on the right, e.g. a paste button. */
  trailing?: ReactNode
}

export function TextField({ error, hint, label, mono = false, onBlur, onFocus, trailing, ...input }: TextFieldProps) {
  const [isFocused, setIsFocused] = useState(false)
  // The border is what shows where the field is, so every state keeps at least 3:1 against ground and surface.
  const border = error ? 'border-yellow' : isFocused ? 'border-accent' : 'border-line-field'

  return (
    <View className="gap-2">
      <Text variant="label">{label}</Text>
      <View className={cx('min-h-13 flex-row items-center rounded-md border bg-ground', border)}>
        <TextInput
          accessibilityHint={error ?? hint}
          accessibilityLabel={label}
          autoCapitalize="none"
          autoCorrect={false}
          className={cx('min-h-13 flex-1 px-3.5 py-3 text-ink', mono ? 'font-mono text-label' : 'font-body text-body')}
          cursorColor={colors.accent}
          maxFontSizeMultiplier={1.6}
          placeholderTextColor={colors.faint}
          selectionColor={colors.accentLine}
          selectionHandleColor={colors.accent}
          spellCheck={false}
          textAlignVertical="center"
          {...input}
          onBlur={(event) => {
            setIsFocused(false)
            onBlur?.(event)
          }}
          onFocus={(event) => {
            setIsFocused(true)
            onFocus?.(event)
          }}
        />
        {trailing}
      </View>
      {error ? (
        <View accessibilityLiveRegion="polite" className="flex-row items-center gap-1.5">
          <Icon color={status.yellow.fg} name="alert" size={14} strokeWidth={2.6} />
          <Text tone="yellow" variant="caption">
            {error}
          </Text>
        </View>
      ) : hint ? (
        <Text variant="caption">{hint}</Text>
      ) : null}
    </View>
  )
}
