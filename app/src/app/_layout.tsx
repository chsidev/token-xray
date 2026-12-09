import '../global.css'

import * as SplashScreen from 'expo-splash-screen'
import { Stack } from 'expo-router/stack'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'

import { AppProviders } from '@/features/core/data-access/app-providers'
import { useAppFonts } from '@/theme/fonts'
import { colors, motion } from '@/theme/tokens'

// Hold the splash until our fonts are in, so the first frame is already in the right type.
SplashScreen.preventAutoHideAsync().catch(() => undefined)
SplashScreen.setOptions({ duration: motion.base, fade: true })

// A screen opened from a link (share sheet, notification) still has the tabs underneath to go back to.
export const unstable_settings = { anchor: '(tabs)' }

export default function RootLayout() {
  const fontsReady = useAppFonts()

  useEffect(() => {
    if (fontsReady) {
      SplashScreen.hideAsync().catch(() => undefined)
    }
  }, [fontsReady])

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
    </AppProviders>
  )
}
