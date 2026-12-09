import '../global.css'

import * as SplashScreen from 'expo-splash-screen'
import { Stack } from 'expo-router/stack'
import { StatusBar } from 'expo-status-bar'

import { AppProviders } from '@/features/core/data-access/app-providers'
import { IncomingShare } from '@/features/input/IncomingShare'
import { SPLASH_FADE_MS, useLaunchSplash } from '@/features/shell/use-launch-splash'
import { AlertTaps } from '@/features/watch/notify'
// Also defines the background task at module level (the entry imports it too, for headless runs).
import { useWatchTaskSync } from '@/features/watch/task'
import { ToastHost } from '@/theme/components/Toast'
import { useAppFonts } from '@/theme/fonts'
import { colors } from '@/theme/tokens'

// Hold the splash until our fonts are in, so the first frame is already in the right type.
SplashScreen.preventAutoHideAsync().catch(() => undefined)
SplashScreen.setOptions({ duration: SPLASH_FADE_MS, fade: true })

// A screen opened from a link (share sheet, notification) still has the tabs underneath to go back to.
export const unstable_settings = { anchor: '(tabs)' }

// The result slides in from the right; a cold start from a share or an alert keeps the splash up until it has.
const RESULT_SLIDE_MS = 400

export default function RootLayout() {
  const fontsReady = useAppFonts()
  const splash = useLaunchSplash(fontsReady)
  useWatchTaskSync()

  if (!fontsReady) {
    return null
  }

  return (
    <AppProviders>
      <StatusBar style="light" />
      <Stack screenOptions={{ contentStyle: { backgroundColor: colors.ground }, headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="result/[address]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="scan" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="onboarding" options={{ animation: 'fade', gestureEnabled: false }} />
      </Stack>
      <IncomingShare onHandled={(action) => splash.releaseAfter(action.kind === 'one' ? RESULT_SLIDE_MS : 0)} />
      <AlertTaps onOpened={() => splash.releaseAfter(RESULT_SLIDE_MS)} />
      <ToastHost covered={!splash.down} />
    </AppProviders>
  )
}
