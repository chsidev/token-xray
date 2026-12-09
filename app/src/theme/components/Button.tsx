import { ActivityIndicator, Pressable, Text as RNText } from 'react-native'

import { Icon, type IconName } from '@/theme/components/Icon'
import { cx } from '@/theme/cx'
import { colors } from '@/theme/tokens'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost'

type VariantStyle = { container: string; label: string; content: string }

const variants: Record<ButtonVariant, VariantStyle> = {
  // The one cyan call to action per screen.
  primary: { container: 'bg-accent active:opacity-85', content: colors.accentInk, label: 'text-accent-ink' },
  secondary: {
    container: 'border border-line-3 bg-surface-2 active:bg-surface',
    content: colors.ink,
    label: 'text-ink',
  },
  ghost: { container: 'bg-transparent active:bg-surface-2', content: colors.ink2, label: 'text-ink-2' },
}

// Not available yet: a quiet surface instead of a faded accent, so the cyan only appears when it can be pressed.
const disabledStyle: Record<ButtonVariant, VariantStyle> = {
  primary: { container: 'border border-line-2 bg-surface-2', content: colors.faint, label: 'text-faint' },
  secondary: { container: 'border border-line-2 bg-surface-2', content: colors.faint, label: 'text-faint' },
  ghost: { container: 'bg-transparent', content: colors.faint, label: 'text-faint' },
}

export type ButtonProps = {
  /** What happens on press, spoken after the label. */
  accessibilityHint?: string
  /** Spoken instead of the label when the label alone is ambiguous. */
  accessibilityLabel?: string
  /** The visible label. */
  children: string
  /** Layout only (margins, alignment, flex). */
  className?: string
  disabled?: boolean
  icon?: IconName
  loading?: boolean
  onPress?: () => void
  /** `lg` is 52 px tall, `md` 44 px; both meet the 44 px touch target. */
  size?: 'lg' | 'md'
  /** Makes it an on/off toggle: a screen reader hears "toggle button" and whether it is on. */
  toggled?: boolean
  variant?: ButtonVariant
}

export function Button({
  accessibilityHint,
  accessibilityLabel,
  children,
  className,
  disabled = false,
  icon,
  loading = false,
  onPress,
  size = 'lg',
  toggled,
  variant = 'primary',
}: ButtonProps) {
  const style = disabled ? disabledStyle[variant] : variants[variant]
  const isInert = disabled || loading

  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel ?? children}
      accessibilityRole={toggled === undefined ? 'button' : 'togglebutton'}
      accessibilityState={{ busy: loading, checked: toggled, disabled: isInert }}
      className={cx(
        'flex-row items-center justify-center gap-2.5 rounded-md px-5',
        size === 'lg' ? 'h-13' : 'h-11',
        style.container,
        className,
      )}
      disabled={isInert}
      onPress={onPress}
    >
      {loading ? (
        <ActivityIndicator color={style.content} size="small" />
      ) : icon ? (
        <Icon color={style.content} name={icon} size={20} strokeWidth={icon === 'xray' ? 2.6 : 2.2} />
      ) : null}
      <RNText
        className={cx('font-body-bold', size === 'lg' ? 'text-headline' : 'text-callout', style.label)}
        maxFontSizeMultiplier={1.4}
        numberOfLines={1}
      >
        {children}
      </RNText>
    </Pressable>
  )
}
