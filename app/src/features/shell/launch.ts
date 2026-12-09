import { getShareExtensionKey, ShareIntentModule } from 'expo-share-intent'

import { launchSource, type LaunchSource } from '@/features/shell/launch-source'
import { launchedByAlert } from '@/features/watch/notify'

/** True when Android started the app to deliver a share that hasn't been read yet: a cold start from the share sheet. */
function launchedByShare(): boolean {
  try {
    return ShareIntentModule?.hasShareIntent(getShareExtensionKey()) === true
  } catch {
    return false
  }
}

let current: LaunchSource | undefined

/**
 * What started this run of the app. Read once, on first use at startup, before the share and alert handlers
 * consume what was waiting; every later call gives the same answer.
 */
export function currentLaunch(): LaunchSource {
  current ??= launchSource({ alertPending: launchedByAlert(), sharePending: launchedByShare() })
  return current
}
