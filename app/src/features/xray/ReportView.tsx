import type { Verdict, XrayReport } from '@xray/shared'
import { useMemo, type ReactNode } from 'react'
import { View } from 'react-native'

import { CheckRow } from '@/features/xray/CheckRow'
import { GeckoTerminalCredit } from '@/features/xray/GeckoTerminalCredit'
import { bySeverity } from '@/features/xray/severity'
import { TokenHeader } from '@/features/xray/TokenHeader'
import { VerdictHero } from '@/features/xray/VerdictHero'
import { Icon } from '@/theme/components/Icon'
import { Screen } from '@/theme/components/Screen'
import { Text } from '@/theme/components/Text'
import { colors } from '@/theme/tokens'

export type ReportViewProps = {
  /** Actions under the checks, above the attribution. Task 8 puts the Watch button here. */
  footerActions?: ReactNode
  report: XrayReport
  verdict: Verdict
}

/** A finished X-ray: who, the verdict, every check (worst first), then where the data came from. */
export function ReportView({ footerActions, report, verdict }: ReportViewProps) {
  const checks = useMemo(() => bySeverity(verdict.checks), [verdict])

  return (
    <Screen contentClassName="gap-6" edges={['bottom']}>
      <TokenHeader report={report} />
      <VerdictHero verdict={verdict} />

      <View className="gap-3">
        <View className="gap-1">
          <Text accessibilityRole="header" variant="overline">
            What we checked
          </Text>
          <Text variant="caption">Tap a check to see the number behind it and where it came from.</Text>
        </View>
        <View className="gap-2">
          {checks.map((check, index) => (
            <CheckRow check={check} index={index} key={check.id} />
          ))}
        </View>
      </View>

      {report.partial.length > 0 ? (
        <View accessible className="flex-row items-center gap-3 rounded-lg border border-line-3 bg-surface-2 px-4 py-3">
          <Icon color={colors.accent} name="info" size={18} />
          <Text className="flex-1" tone="ink-2" variant="callout">
            Some data was unavailable.
          </Text>
        </View>
      ) : null}

      {footerActions}

      <GeckoTerminalCredit />
    </Screen>
  )
}
