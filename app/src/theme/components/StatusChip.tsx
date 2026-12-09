import type { Status } from '@xray/shared'
import { Text as RNText, View } from 'react-native'

import { Icon, type IconName } from '@/theme/components/Icon'
import { cx } from '@/theme/cx'
import { status as statusTokens } from '@/theme/tokens'

type ChipLook = { container: string; icon: IconName; label: string }

// Colour is never the only signal: each status has its own glyph and word.
const looks: Record<Status, ChipLook> = {
  red: { container: 'border-red-line bg-red-soft', icon: 'cross', label: 'text-red' },
  yellow: { container: 'border-yellow-line bg-yellow-soft', icon: 'alert', label: 'text-yellow' },
  green: { container: 'border-green-line bg-green-soft', icon: 'check', label: 'text-green' },
  unknown: { container: 'border-unknown-line bg-unknown-soft', icon: 'question', label: 'text-unknown' },
}

export type StatusChipProps = {
  className?: string
  /** Replaces the status word, e.g. "4 red flags". Keep it a word, not a number alone. */
  label?: string
  /** Inside a row whose own label already says it: hidden from screen readers, so it isn't a second stop. */
  silent?: boolean
  status: Status
}

export function StatusChip({ className, label, silent = false, status }: StatusChipProps) {
  const look = looks[status]
  const text = label ?? statusTokens[status].label

  return (
    <View
      accessibilityElementsHidden={silent}
      accessibilityLabel={silent ? undefined : text}
      accessible={!silent}
      className={cx(
        'flex-row items-center gap-1.5 self-start rounded-full border px-2.5 py-1',
        look.container,
        className,
      )}
      importantForAccessibility={silent ? 'no-hide-descendants' : 'auto'}
    >
      <Icon color={statusTokens[status].fg} name={look.icon} size={12} strokeWidth={2.8} />
      <RNText className={cx('font-body-bold text-caption', look.label)} maxFontSizeMultiplier={1.6}>
        {text}
      </RNText>
    </View>
  )
}
