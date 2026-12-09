import type { AlertEvent } from '@xray/shared'
import {
  addNotificationResponseReceivedListener,
  AndroidImportance,
  clearLastNotificationResponse,
  getLastNotificationResponse,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useEffect, useEffectEvent, useState } from 'react'
import { AppState, Platform } from 'react-native'

import { alertPermission, type AlertPermission } from '@/features/watch/alert-permission'
import { createAlertTapHandler } from '@/features/watch/alert-tap'
import { readJson, STORAGE_KEYS, writeJson } from '@/lib/storage'

export type { AlertPermission } from '@/features/watch/alert-permission'

/*
 * Local notifications only: no push token, no FCM, no server. Alerts are posted on this phone by the watch check.
 */

/** Android files the alerts under this channel, which the person can tune in Settings. */
export const WATCH_CHANNEL_ID = 'watch-alerts'

async function ensureWatchChannel(): Promise<void> {
  if (Platform.OS !== 'android') {
    return
  }
  await setNotificationChannelAsync(WATCH_CHANNEL_ID, {
    importance: AndroidImportance.HIGH,
    name: 'Watch alerts',
  })
}

/** Shows an alert now: its title and body word for word, with the token's address to open on tap. */
export async function notifyAlert(event: AlertEvent): Promise<void> {
  await ensureWatchChannel()
  await scheduleNotificationAsync({
    content: { body: event.body, data: { address: event.address }, title: event.title },
    trigger: Platform.OS === 'android' ? { channelId: WATCH_CHANNEL_ID } : null,
  })
}

/** Alerts that arrive while the app is open still show as a banner, like they would in the background. */
export function showAlertsInForeground(): void {
  setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  })
}

const hasAsked = () => readJson(STORAGE_KEYS.alertsAsked) === true

export async function getAlertPermission(): Promise<AlertPermission> {
  return alertPermission(await getPermissionsAsync(), hasAsked())
}

/**
 * Asks Android for permission to show alerts, only if this app has never asked: called when the person taps Watch,
 * never at launch. Otherwise answers with the current permission without a prompt.
 */
export async function askForAlertsOnce(): Promise<AlertPermission> {
  const current = await getAlertPermission()
  if (current !== 'undetermined') {
    return current
  }
  // Android shows the prompt only once a channel exists.
  await ensureWatchChannel()
  const answer = await requestPermissionsAsync()
  writeJson(STORAGE_KEYS.alertsAsked, true)
  return alertPermission(answer, true)
}

/**
 * The current permission (null until read), and a way to read it again. Also read again when the screen comes into
 * view and when the app comes back to the front.
 */
export function useAlertPermission(): [permission: AlertPermission | null, refresh: () => void] {
  const [permission, setPermission] = useState<AlertPermission | null>(null)
  const refresh = useCallback(() => {
    getAlertPermission()
      .then(setPermission)
      .catch(() => undefined)
  }, [])

  useFocusEffect(refresh)
  // Back from Settings: turning notifications on there takes effect straight away.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refresh()
      }
    })
    return () => subscription.remove()
  }, [refresh])

  return [permission, refresh]
}

/** True when the app was started by a tap on an alert that hasn't been handled yet: a cold start from one. */
export function launchedByAlert(): boolean {
  try {
    return getLastNotificationResponse() !== null
  } catch {
    return false
  }
}

/**
 * Opens the X-ray of a tapped alert: for a tap that started the app (cold start) and for taps while it runs.
 * `onOpened` is told once the screen is pushed, e.g. to take the launch splash down. Mount once, at the root.
 */
export function useAlertTaps(onOpened?: () => void): void {
  const router = useRouter()
  const opened = useEffectEvent(() => onOpened?.())

  useEffect(() => {
    const handle = createAlertTapHandler((address) => {
      router.push({ params: { address }, pathname: '/result/[address]' })
      opened()
    })
    const consume = (response: unknown) => {
      handle(response)
      // Handled (or not ours): forget it, so a remount or the next launch doesn't open it again.
      clearLastNotificationResponse()
    }

    const launch = getLastNotificationResponse()
    if (launch !== null) {
      consume(launch)
    }
    const subscription = addNotificationResponseReceivedListener(consume)
    return () => subscription.remove()
  }, [router])
}

/** Mounts `useAlertTaps` next to the root navigator, so it only runs once there is a navigator to push onto. */
export function AlertTaps({ onOpened }: { onOpened?: () => void }): null {
  useAlertTaps(onOpened)
  return null
}
