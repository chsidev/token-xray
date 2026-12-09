import { getShareExtensionKey, ShareIntentModule } from 'expo-share-intent'
import * as SplashScreen from 'expo-splash-screen'
import { useEffect, useState } from 'react'

import { launchedByAlert } from '@/features/watch/notify'

/** The longest the splash waits for a share or an alert tap to be handled, in case it never is. */
const LINK_WAIT_MAX_MS = 3000

/** True when Android started the app to deliver a share that hasn't been read yet: a cold start from the share sheet. */
function launchedByShare(): boolean {
  try {
    return ShareIntentModule?.hasShareIntent(getShareExtensionKey()) === true
  } catch {
    return false
  }
}

/**
 * Holds the splash until the fonts are in. On a cold start from the share sheet or from a tap on a watch alert it
 * also waits until that token's screen is up, so the X-ray is the first thing the person sees, with Home under it
 * for Back. The share and alert handlers call `releaseAfter(ms)` once they have acted.
 */
export function useLaunchSplash(fontsReady: boolean) {
  const [waitingForLink, setWaitingForLink] = useState(() => launchedByShare() || launchedByAlert())

  useEffect(() => {
    if (fontsReady && !waitingForLink) {
      SplashScreen.hideAsync().catch(() => undefined)
    }
  }, [fontsReady, waitingForLink])

  useEffect(() => {
    if (!waitingForLink) {
      return
    }
    const timer = setTimeout(() => setWaitingForLink(false), LINK_WAIT_MAX_MS)
    return () => clearTimeout(timer)
  }, [waitingForLink])

  return {
    releaseAfter: (ms: number) => {
      setTimeout(() => setWaitingForLink(false), ms)
    },
  }
}
