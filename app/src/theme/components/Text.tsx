import { Text as RNText, type TextProps as RNTextProps } from 'react-native'

import { cx } from '@/theme/cx'

export type TextVariant =
  | 'numeral'
  | 'display'
  | 'title'
  | 'heading'
  | 'headline'
  | 'body'
  | 'callout'
  | 'label'
  | 'caption'
  | 'mono'
  | 'figure'
  | 'overline'

export type TextTone = 'ink' | 'ink-2' | 'muted' | 'faint' | 'accent' | 'accent-ink' | 'red' | 'yellow' | 'green'

// Space Grotesk carries the voice, Inter does the reading, JetBrains Mono shows numbers and addresses
// (`mono` inline, `figure` when the number is the point).
const variantClass: Record<TextVariant, string> = {
  numeral: 'font-display text-numeral',
  display: 'font-display text-display',
  title: 'font-display text-title',
  heading: 'font-display text-heading',
  headline: 'font-body-semibold text-headline',
  body: 'font-body text-body',
  callout: 'font-body text-callout',
  label: 'font-body-semibold text-label',
  caption: 'font-body text-caption',
  mono: 'font-mono text-label',
  figure: 'font-mono-semibold text-heading',
  overline: 'font-mono-semibold text-overline uppercase',
}

const defaultTone: Record<TextVariant, TextTone> = {
  numeral: 'ink',
  display: 'ink',
  title: 'ink',
  heading: 'ink',
  headline: 'ink',
  body: 'muted',
  callout: 'ink-2',
  label: 'ink-2',
  caption: 'faint',
  mono: 'ink-2',
  figure: 'ink',
  overline: 'faint',
}

const toneClass: Record<TextTone, string> = {
  ink: 'text-ink',
  'ink-2': 'text-ink-2',
  muted: 'text-muted',
  faint: 'text-faint',
  accent: 'text-accent',
  'accent-ink': 'text-accent-ink',
  red: 'text-red',
  yellow: 'text-yellow',
  green: 'text-green',
}

// Big type is already big: cap how far it grows with the system font size so it stays on screen.
const maxScale: Record<TextVariant, number> = {
  numeral: 1.15,
  display: 1.3,
  title: 1.3,
  heading: 1.5,
  headline: 1.6,
  body: 2,
  callout: 2,
  label: 2,
  caption: 2,
  mono: 1.8,
  figure: 1.5,
  overline: 1.6,
}

export type TextProps = RNTextProps & {
  /** Layout only (margins, flex, alignment). Typography and colour come from `variant` and `tone`. */
  className?: string
  tone?: TextTone
  variant?: TextVariant
}

export function Text({ className, tone, variant = 'body', ...props }: TextProps) {
  const isHeading = variant === 'display' || variant === 'title' || variant === 'heading'

  return (
    <RNText
      accessibilityRole={isHeading ? 'header' : undefined}
      maxFontSizeMultiplier={maxScale[variant]}
      {...props}
      className={cx(variantClass[variant], toneClass[tone ?? defaultTone[variant]], className)}
    />
  )
}
