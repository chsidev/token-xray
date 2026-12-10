import type { Verdict, XrayReport } from '@xray/shared'

import { askForAlertsOnce } from '@/features/watch/notify'
import { tokenLabel, useIsWatched, watch } from '@/features/watch/store'
import { createWatchToggle } from '@/features/watch/watch-toggle'
import { Button } from '@/theme/components/Button'
import { showToast } from '@/theme/toast'

/** One toggle for every Watch button, so a tap on any screen sees a pending add of the same token. */
const toggleWatch = createWatchToggle({
  askForAlerts: askForAlertsOnce,
  now: () => new Date(),
  store: watch,
  toast: showToast,
})

export type WatchButtonProps = { report: XrayReport; verdict: Verdict }

/**
 * Watch / Watching for the token on screen. Watching starts from this report (no extra request); the first time,
 * it also asks Android for permission to show alerts, in context, never at launch. See createWatchToggle.
 */
export function WatchButton({ report, verdict }: WatchButtonProps) {
  const watching = useIsWatched(report.address)
  const label = tokenLabel({ address: report.address, symbol: report.token.symbol })

  return (
    <Button
      accessibilityHint={
        watching
          ? 'Stops the background checks for this token.'
          : 'Checks it in the background and alerts you to big drops or new red flags.'
      }
      accessibilityLabel={watching ? `Watching ${label}` : `Watch ${label}`}
      icon={watching ? 'check' : 'bell'}
      onPress={() => {
        toggleWatch(report, verdict).catch(() => undefined)
      }}
      toggled={watching}
      variant={watching ? 'secondary' : 'primary'}
    >
      {watching ? 'Watching' : 'Watch'}
    </Button>
  )
}
