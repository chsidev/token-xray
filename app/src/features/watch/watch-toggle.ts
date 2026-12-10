import type { Verdict, XrayReport } from '@xray/shared'

import type { AlertPermission } from '@/features/watch/alert-permission'
import { tokenLabel, WATCH_FULL_MESSAGE, watchEntryFor, type WatchStore } from '@/features/watch/store'

/** Everything Watch touches, so tests can pass their own. */
export type WatchToggleDeps = {
  askForAlerts: () => Promise<AlertPermission>
  now: () => Date
  store: Pick<WatchStore, 'add' | 'has' | 'remove'>
  toast: (message: string) => void
}

/**
 * Watch / stop watching the token a report is about, with its toast. Watching starts from the report (no extra
 * request); the first time, it also asks Android for permission to show alerts, in context, never at launch.
 *
 * While a token is being added, or its permission prompt is up, more taps on it are ignored: a quick double tap
 * would otherwise stop watching it before the prompt even appears, and the "Watching" toast would then follow for
 * a token that isn't watched. The toast is only shown if the token is still on the list once the prompt is answered.
 */
export function createWatchToggle({ askForAlerts, now, store, toast }: WatchToggleDeps) {
  const pending = new Set<string>()

  async function startWatching(report: XrayReport, verdict: Pick<Verdict, 'reds'>, label: string) {
    const outcome = store.add(watchEntryFor(report, verdict, now()))
    if (outcome === 'full') {
      toast(WATCH_FULL_MESSAGE)
      return
    }
    if (outcome !== 'added') {
      return
    }
    const permission = await askForAlerts().catch((): AlertPermission => 'denied')
    // Taken off the list while the prompt was up (from the Watchlist, say): there is nothing to confirm.
    if (!store.has(report.address)) {
      return
    }
    toast(
      permission === 'granted'
        ? `Watching ${label}. We'll alert you if its liquidity or price falls sharply, or a new red flag appears.`
        : `Watching ${label}. Turn on notifications to get alerts.`,
    )
  }

  return async function toggle(report: XrayReport, verdict: Pick<Verdict, 'reds'>): Promise<void> {
    const { address } = report
    if (pending.has(address)) {
      return
    }
    const label = tokenLabel({ address, symbol: report.token.symbol })
    if (store.has(address)) {
      store.remove(address)
      toast(`Stopped watching ${label}.`)
      return
    }
    pending.add(address)
    try {
      await startWatching(report, verdict, label)
    } finally {
      pending.delete(address)
    }
  }
}
