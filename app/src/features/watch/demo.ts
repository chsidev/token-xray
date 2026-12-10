import { plural } from '@xray/shared'

import type { AlertPermission } from '@/features/watch/alert-permission'
import type { WatchCheckOutcome } from '@/features/watch/check'
import { watch, type WatchStore } from '@/features/watch/store'

/*
 * The Watchlist's hidden tools (long-press the title). Background checks run when Android decides, so a demo
 * needs a way to run one now and a change worth alerting on.
 */

/** How much more liquidity the last check is made to have had, so an unchanged token reads as a large drop. */
const SIMULATED_FACTOR = 3

/**
 * Makes each token's last check look like it had 3x the liquidity it really had (unknown figures, and tokens with
 * no full check yet, are left alone), so the next check sends a real liquidity alert. Returns how many tokens were
 * changed.
 */
export function simulateLiquidityDrop(store: Pick<WatchStore, 'list' | 'record'> = watch): number {
  const inflated = store
    .list()
    .flatMap(({ last }) =>
      last === null || last.totalReserveUsd === null
        ? []
        : [{ ...last, totalReserveUsd: last.totalReserveUsd * SIMULATED_FACTOR }],
    )
  store.record(inflated)
  return inflated.length
}

/** The line shown after "Simulate a liquidity drop". */
export function simulatedMessage(changed: number, watched: number): string {
  if (watched === 0) {
    return 'Watch a token first.'
  }
  if (changed === 0) {
    return 'None of your tokens has a liquidity figure to change.'
  }
  return `Done for ${plural(changed, 'token')}. Tap Check now to get the alert.`
}

/**
 * The toast after "Check now". `permission` is whether alerts can show (null when it couldn't be read): with
 * notifications off, the alerts were never seen, so the toast says that instead of counting them as sent.
 */
export function checkNowMessage(outcome: WatchCheckOutcome, permission: AlertPermission | null): string {
  switch (outcome.kind) {
    case 'empty':
      return "You're not watching any tokens yet."
    case 'failed':
      if (outcome.reason === 'offline') {
        return "Couldn't check. You seem to be offline."
      }
      if (outcome.reason === 'rate_limited') {
        return "Couldn't check. Too many checks just now, so try again in a minute."
      }
      return "Couldn't check right now. Try again in a minute."
    case 'checked': {
      if (outcome.checked === 0) {
        return "Couldn't get fresh data for your tokens. Try again in a minute."
      }
      const tokens =
        outcome.checked === outcome.watched
          ? plural(outcome.checked, 'token')
          : `${outcome.checked} of ${plural(outcome.watched, 'token')}`
      const sent = outcome.events.length
      const unseen = permission !== null && permission !== 'granted'
      const alerts =
        sent === 0
          ? 'Nothing changed enough to alert.'
          : unseen
            ? `Notifications are off, so ${plural(sent, 'alert')} ${sent === 1 ? "wasn't" : "weren't"} shown.`
            : `${plural(sent, 'alert')}.`
      return `Checked ${tokens}. ${alerts}`
    }
  }
}
