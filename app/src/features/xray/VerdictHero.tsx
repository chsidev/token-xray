import type { Check, Status, Verdict } from '@xray/shared'
import { View } from 'react-native'

import { bySeverity, describeTally, verdictStatus } from '@/features/xray/severity'
import { Card } from '@/theme/components/Card'
import { Icon, type IconName } from '@/theme/components/Icon'
import { Text, type TextTone } from '@/theme/components/Text'
import { cx } from '@/theme/cx'
import { status as statusTokens } from '@/theme/tokens'

const numeralTone: Record<Status, TextTone> = { green: 'green', red: 'red', unknown: 'muted', yellow: 'yellow' }

const glyph: Record<Status, { container: string; icon: IconName }> = {
  green: { container: 'border-green-line bg-green-soft', icon: 'check' },
  red: { container: 'border-red-line bg-red-soft', icon: 'cross' },
  unknown: { container: 'border-unknown-line bg-unknown-soft', icon: 'question' },
  yellow: { container: 'border-yellow-line bg-yellow-soft', icon: 'alert' },
}

// "Not checked" segments read as empty slots rather than a fourth colour.
const segment: Record<Status, string> = {
  green: 'bg-green',
  red: 'bg-red',
  unknown: 'bg-unknown-line',
  yellow: 'bg-yellow',
}

/** "3 things to watch" splits into the count and its words, so the count can lead in big type. */
function splitCount(headline: string): { count: string; words: string } | null {
  const match = /^(\d+) (.+)$/.exec(headline)
  return match ? { count: match[1] ?? '', words: match[2] ?? '' } : null
}

/**
 * The subline as it reads under the headline. Shared's subline starts by repeating the headline ("5 things to
 * watch · 2 we couldn't check"), so under the big count it continues instead: "and 2 we couldn't check".
 */
function continuation(headline: string, subline: string): string {
  if (subline === headline) {
    return 'Nothing else to watch'
  }
  const lead = `${headline} · `
  return subline.startsWith(lead) ? `and ${subline.slice(lead.length)}` : subline
}

/** The answer first: the verdict in big type, what it adds up to, and every check as one segment of a bar. */
export function VerdictHero({ verdict }: { verdict: Verdict }) {
  const status = verdictStatus(verdict)
  const split = splitCount(verdict.headline)
  const subline = continuation(verdict.headline, verdict.subline)
  // Said, not shown: a screen reader reads "·" as a symbol name.
  const spoken = `${verdict.headline}, ${subline.replaceAll(' · ', ', ')}.`

  return (
    <Card padding="lg" tone={status}>
      <View accessibilityLabel={spoken} accessibilityRole="header" accessible className="gap-2">
        {split ? (
          <View className="flex-row items-end gap-3">
            <Text tone={numeralTone[status]} variant="numeral">
              {split.count}
            </Text>
            <Text className="flex-1 pb-1.5" variant="title">
              {split.words}
            </Text>
          </View>
        ) : (
          <View className="flex-row items-center gap-3">
            <View className={cx('size-11 items-center justify-center rounded-full border', glyph[status].container)}>
              <Icon color={statusTokens[status].fg} name={glyph[status].icon} size={20} strokeWidth={2.6} />
            </View>
            <Text className="flex-1" variant="title">
              {verdict.headline}
            </Text>
          </View>
        )}
        <Text tone="ink-2" variant="callout">
          {subline}
        </Text>
      </View>

      <SegmentBar checks={verdict.checks} label={describeTally(verdict)} />

      <Text variant="caption">From public on-chain data. Not financial advice.</Text>
    </Card>
  )
}

function SegmentBar({ checks, label }: { checks: Check[]; label: string }) {
  return (
    <View accessibilityLabel={label} accessible className="flex-row gap-1">
      {bySeverity(checks).map((check) => (
        <View className={cx('h-1.5 flex-1 rounded-full', segment[check.status])} key={check.id} />
      ))}
    </View>
  )
}
