import type { Status } from '@xray/shared'
import { View, type ViewProps } from 'react-native'

import { cx } from '@/theme/cx'

const toneBorder: Record<Status | 'default', string> = {
  default: 'border-line',
  red: 'border-red-line',
  yellow: 'border-yellow-line',
  green: 'border-green-line',
  unknown: 'border-unknown-line',
}

export type CardProps = ViewProps & {
  /** Layout only (margins, gap, flex). */
  className?: string
  /** `lg` for hero cards, `md` for list rows and forms. */
  padding?: 'md' | 'lg'
  /** Tints the hairline with a status colour; the content still has to say what the status is. */
  tone?: Status | 'default'
}

export function Card({ className, padding = 'md', tone = 'default', ...props }: CardProps) {
  return (
    <View
      {...props}
      className={cx(
        'rounded-xl border bg-surface',
        padding === 'lg' ? 'gap-4 p-5' : 'gap-3 p-4',
        toneBorder[tone],
        className,
      )}
    />
  )
}
