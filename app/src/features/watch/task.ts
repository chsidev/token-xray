import * as BackgroundTask from 'expo-background-task'
import * as TaskManager from 'expo-task-manager'
import { useEffect, useSyncExternalStore } from 'react'

import { checkWatchlist } from '@/features/watch/check'
import { showAlertsInForeground } from '@/features/watch/notify'
import { watch } from '@/features/watch/store'

/*
 * The background check. This module is imported by the app entry (index.js) and the root layout, so the task is
 * defined whenever the JS runs, including when Android starts it headless to run the task with no screen.
 */

export const WATCH_TASK = 'xray-watch'

/** Minutes between background checks, at the least. Android picks the actual time. */
const WATCH_INTERVAL_MINUTES = 15

TaskManager.defineTask(WATCH_TASK, async () => {
  try {
    const outcome = await checkWatchlist()
    return outcome.kind === 'failed'
      ? BackgroundTask.BackgroundTaskResult.Failed
      : BackgroundTask.BackgroundTaskResult.Success
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed
  }
})

showAlertsInForeground()

const isWatching = () => watch.list().length > 0

/** Registers the task while something is watched and unregisters it when nothing is. Can be called repeatedly. */
async function applyWatchTask(): Promise<void> {
  const wanted = isWatching()
  const registered = await TaskManager.isTaskRegisteredAsync(WATCH_TASK)
  if (wanted && !registered) {
    if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available) {
      return
    }
    await BackgroundTask.registerTaskAsync(WATCH_TASK, { minimumInterval: WATCH_INTERVAL_MINUTES })
  } else if (!wanted && registered) {
    await BackgroundTask.unregisterTaskAsync(WATCH_TASK)
  }
}

// One change at a time, each reading the list as it is then, so quick add/remove taps end in the right state.
let pending: Promise<void> = Promise.resolve()

function syncWatchTask(): void {
  pending = pending.then(applyWatchTask).catch((error: unknown) => {
    if (__DEV__) {
      console.warn('watch: could not update the background task', error)
    }
  })
}

/** Keeps the background task in step with the watchlist: once at launch, then whenever it fills or empties. */
export function useWatchTaskSync(): void {
  // Only empty vs not: a check storing new baselines doesn't re-render the root.
  const watching = useSyncExternalStore(watch.subscribe, isWatching)
  useEffect(() => {
    syncWatchTask()
  }, [watching])
}
