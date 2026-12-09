import { getShareExtensionKey, ShareIntentModule } from 'expo-share-intent'
import * as SplashScreen from 'expo-splash-screen'
import { useEffect, useState } from 'react'

/** The longest the splash waits for a share to be read, in case it never arrives. */
const SHARE_WAIT_MAX_MS = 3000

/** True when Android started the app to deliver a share that hasn't been read yet: a cold start from the share sheet. */
function launchedByShare(): boolean {
  try {
    return ShareIntentModule?.hasShareIntent(getShareExtensionKey()) === true
  } catch {
    return false
  }
}

/**
 * Holds the splash until the fonts are in. On a cold start from the share sheet it also waits until the shared
 * token's screen is up, so the X-ray is the first thing the person sees, with Home under it for Back.
 * The share handler calls `releaseAfter(ms)` once it has acted.
 */
export function useLaunchSplash(fontsReady: boolean) {
  const [waitingForShare, setWaitingForShare] = useState(launchedByShare)

  useEffect(() => {
    if (fontsReady && !waitingForShare) {
      SplashScreen.hideAsync().catch(() => undefined)
    }
  }, [fontsReady, waitingForShare])

  useEffect(() => {
    if (!waitingForShare) {
      return
    }
    const timer = setTimeout(() => setWaitingForShare(false), SHARE_WAIT_MAX_MS)
    return () => clearTimeout(timer)
  }, [waitingForShare])

  return {
    releaseAfter: (ms: number) => {
      setTimeout(() => setWaitingForShare(false), ms)
    },
  }
}
