import * as SplashScreen from 'expo-splash-screen'
import { useEffect, useState } from 'react'

import { currentLaunch } from '@/features/shell/launch'
import { motion } from '@/theme/tokens'

/** The longest the splash waits for a share or an alert tap to be handled, in case it never is. */
const LINK_WAIT_MAX_MS = 3000

/** How long the splash takes to fade out once released (the root layout passes it to expo-splash-screen). */
export const SPLASH_FADE_MS = motion.base

/**
 * How long a slow phone can take, after the release, to draw its first frame and start that fade. Measured on a
 * software-rendered emulator: up to about 0.8 s, so `down` allows a little more.
 */
const FIRST_FRAME_ALLOWANCE_MS = 1000

/**
 * Holds the splash until the fonts are in. On a cold start from the share sheet or from a tap on a watch alert it
 * also waits until that token's screen is up, so the X-ray is the first thing the person sees, with Home under it
 * for Back. The share and alert handlers call `releaseAfter(ms)` once they have acted. `down` turns true once the
 * splash has faded out, so anything timed for the person to see (a toast) starts only then.
 */
export function useLaunchSplash(fontsReady: boolean) {
  const [waitingForLink, setWaitingForLink] = useState(() => currentLaunch() !== 'launcher')
  const [down, setDown] = useState(false)
  const release = fontsReady && !waitingForLink

  useEffect(() => {
    if (!release) {
      return
    }
    SplashScreen.hideAsync().catch(() => undefined)
    // hideAsync only lets the app draw; the splash fades out over SPLASH_FADE_MS once that first frame is up.
    const timer = setTimeout(() => setDown(true), FIRST_FRAME_ALLOWANCE_MS + SPLASH_FADE_MS)
    return () => clearTimeout(timer)
  }, [release])

  useEffect(() => {
    if (!waitingForLink) {
      return
    }
    const timer = setTimeout(() => setWaitingForLink(false), LINK_WAIT_MAX_MS)
    return () => clearTimeout(timer)
  }, [waitingForLink])

  return {
    down,
    releaseAfter: (ms: number) => {
      setTimeout(() => setWaitingForLink(false), ms)
    },
  }
}
