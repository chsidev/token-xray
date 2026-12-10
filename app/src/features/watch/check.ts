import { diffSnapshots, type AlertEvent, type Snapshot } from '@xray/shared'

import { postSnapshots } from '@/api/client'
import { ApiClientError, type ApiErrorKind } from '@/api/errors'
import { notifyAlert } from '@/features/watch/notify'
import { parseSnapshot, watch, type WatchStore } from '@/features/watch/store'

/** Everything a check touches, so tests (and nothing else) can swap in their own. */
export type WatchCheckDeps = {
  fetchSnapshots: (addresses: string[]) => Promise<Snapshot[]>
  store: Pick<WatchStore, 'list' | 'record'>
  notify: (event: AlertEvent) => Promise<void>
  now: () => Date
}

/**
 * How a check went:
 *  - empty:   nothing is watched, so nothing was asked
 *  - failed:  no usable answer (offline, rate limited, Worker error); nothing was stored or sent
 *  - checked: `checked` of the `watched` tokens came back and are the new baselines; `events` were sent
 */
export type WatchCheckOutcome =
  | { kind: 'empty' }
  | { kind: 'failed'; reason: ApiErrorKind; watched: number }
  | { kind: 'checked'; checked: number; events: AlertEvent[]; watched: number }

const defaults: WatchCheckDeps = {
  fetchSnapshots: (addresses) => postSnapshots(addresses),
  notify: notifyAlert,
  now: () => new Date(),
  store: watch,
}

async function check({ fetchSnapshots, notify, now, store }: WatchCheckDeps): Promise<WatchCheckOutcome> {
  const watched = store.list()
  if (watched.length === 0) {
    return { kind: 'empty' }
  }

  let answer: Snapshot[]
  try {
    answer = await fetchSnapshots(watched.map((e) => e.address))
  } catch (error) {
    return {
      kind: 'failed',
      reason: error instanceof ApiClientError ? error.kind : 'upstream',
      watched: watched.length,
    }
  }

  // Each returned snapshot is checked like stored data; a malformed one counts as missing.
  const byAddress = new Map<string, Snapshot>()
  for (const raw of answer) {
    const snapshot = parseSnapshot(raw)
    if (snapshot !== null) {
      byAddress.set(snapshot.address, snapshot)
    }
  }

  // "Checked 5 min ago" is worked out on this phone's clock, so the baseline carries this phone's time.
  const at = now().toISOString()
  const fresh: Snapshot[] = []
  const events: AlertEvent[] = []
  for (const entry of watched) {
    const next = byAddress.get(entry.address)
    // A token the Worker could not report on keeps its previous baseline and its row (R17, R102).
    if (next === undefined) {
      continue
    }
    // A token watched from a partial report has no baseline yet: this first full check sets it, without an alert.
    const event = entry.last === null ? null : diffSnapshots(entry.last, next)
    if (event !== null) {
      events.push(event)
    }
    fresh.push({ ...next, at })
  }

  // Store first: if the app is stopped part-way through sending, the same change is not alerted twice.
  store.record(fresh)
  for (const event of events) {
    try {
      await notify(event)
    } catch {
      // One alert that could not be shown (notifications off, say) does not stop the others.
    }
  }
  return { checked: fresh.length, events, kind: 'checked', watched: watched.length }
}

let running: Promise<WatchCheckOutcome> | null = null

/**
 * Checks every watched token once: fetches fresh snapshots, compares each with its stored one, stores the new
 * ones and sends one notification per alert. One check runs at a time; a call made while one is running gets
 * that check's outcome. Used by the background task and by "Check now".
 */
export function checkWatchlist(deps: Partial<WatchCheckDeps> = {}): Promise<WatchCheckOutcome> {
  running ??= check({ ...defaults, ...deps }).finally(() => {
    running = null
  })
  return running
}

/** The same check, answering with the alerts it sent. On a network or API failure: [] and nothing stored. */
export async function runWatchCheck(deps: Partial<WatchCheckDeps> = {}): Promise<AlertEvent[]> {
  const outcome = await checkWatchlist(deps)
  return outcome.kind === 'checked' ? outcome.events : []
}
