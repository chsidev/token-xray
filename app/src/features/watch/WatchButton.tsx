import type { Verdict, XrayReport } from '@xray/shared'

import { askForAlertsOnce, type AlertPermission } from '@/features/watch/notify'
import { tokenLabel, useIsWatched, watch, WATCH_FULL_MESSAGE, watchEntryFor } from '@/features/watch/store'
import { Button } from '@/theme/components/Button'
import { showToast } from '@/theme/toast'

export type WatchButtonProps = { report: XrayReport; verdict: Verdict }

/**
 * Watch / Watching for the token on screen. Watching starts from this report (no extra request); the first time,
 * it also asks Android for permission to show alerts, in context, never at launch.
 */
export function WatchButton({ report, verdict }: WatchButtonProps) {
  const watching = useIsWatched(report.address)
  const label = tokenLabel({ address: report.address, symbol: report.token.symbol })

  async function startWatching() {
    const outcome = watch.add(watchEntryFor(report, verdict, new Date()))
    if (outcome === 'full') {
      showToast(WATCH_FULL_MESSAGE)
      return
    }
    if (outcome !== 'added') {
      return
    }
    const permission = await askForAlertsOnce().catch((): AlertPermission => 'denied')
    showToast(
      permission === 'granted'
        ? `Watching ${label}. We'll alert you if its liquidity or price falls sharply, or a new red flag appears.`
        : `Watching ${label}. Turn on notifications to get alerts.`,
    )
  }

  function toggle() {
    if (watching) {
      watch.remove(report.address)
      showToast(`Stopped watching ${label}.`)
    } else {
      startWatching().catch(() => undefined)
    }
  }

  return (
    <Button
      accessibilityHint={
        watching
          ? 'Stops the background checks for this token.'
          : 'Checks it in the background and alerts you to big drops or new red flags.'
      }
      accessibilityLabel={watching ? `Watching ${label}` : `Watch ${label}`}
      icon={watching ? 'check' : 'bell'}
      onPress={toggle}
      toggled={watching}
      variant={watching ? 'secondary' : 'primary'}
    >
      {watching ? 'Watching' : 'Watch'}
    </Button>
  )
}
