import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { Linking, Pressable, View, type AccessibilityActionEvent } from 'react-native'
import Animated from 'react-native-reanimated'

import { askForAlertsOnce, useAlertPermission } from '@/features/watch/notify'
import { MAX_WATCHED, tokenLabel, useWatchlist, watch, type WatchEntry } from '@/features/watch/store'
import {
  CHECK_NOW,
  checkNowWithToast,
  SIMULATE_DROP,
  simulateWithMessage,
  WatchToolsSheet,
} from '@/features/watch/WatchTools'
import { WatchRow } from '@/features/watch/WatchRow'
import { GeckoTerminalCredit } from '@/features/xray/GeckoTerminalCredit'
import { Button } from '@/theme/components/Button'
import { EmptyState } from '@/theme/components/EmptyState'
import { Notice } from '@/theme/components/Notice'
import { Screen } from '@/theme/components/Screen'
import { Text } from '@/theme/components/Text'
import { listEntering } from '@/theme/entering'
import { showToast } from '@/theme/toast'

const TOOL_ACTIONS = [
  { label: CHECK_NOW, name: 'checkNow' },
  { label: SIMULATE_DROP, name: 'simulateDrop' },
]

const NOTIFICATIONS_OFF = 'Turn on notifications to get alerts'

export function WatchlistScreen() {
  const router = useRouter()
  const entries = useWatchlist()
  const [permission, refreshPermission] = useAlertPermission()
  const [toolsOpen, setToolsOpen] = useState(false)

  // "Checked 5 minutes ago" is worked out when the tab comes into view, then once a minute while it stays there.
  const [now, setNow] = useState(() => new Date())
  useFocusEffect(
    useCallback(() => {
      setNow(new Date())
      const timer = setInterval(() => setNow(new Date()), 60_000)
      return () => clearInterval(timer)
    }, []),
  )

  function open(address: string) {
    router.push({ params: { address }, pathname: '/result/[address]' })
  }

  function stopWatching(entry: WatchEntry) {
    watch.remove(entry.address)
    showToast(`Stopped watching ${tokenLabel(entry)}.`)
  }

  // A screen reader reaches the hidden tools through the title's actions and runs them directly.
  function onToolAction(event: AccessibilityActionEvent) {
    if (event.nativeEvent.actionName === 'checkNow') {
      checkNowWithToast().catch(() => undefined)
    } else if (event.nativeEvent.actionName === 'simulateDrop') {
      showToast(simulateWithMessage())
    }
  }

  return (
    <Screen>
      <View className="gap-2 pt-2">
        <Pressable
          accessibilityActions={TOOL_ACTIONS}
          accessibilityRole="header"
          className="self-start"
          delayLongPress={600}
          onAccessibilityAction={onToolAction}
          onLongPress={() => setToolsOpen(true)}
        >
          <Text variant="title">Watchlist</Text>
        </Pressable>
        <Text>Keep an eye on the tokens you care about.</Text>
      </View>

      {entries.length === 0 ? (
        <EmptyState
          actions={
            <Button icon="search" onPress={() => router.navigate('/')} variant="secondary">
              Check a token
            </Button>
          }
          body="Open a check and tap Watch to follow a token. Watched tokens show up here."
          icon="bell"
          title="No tokens watched yet"
        />
      ) : (
        <View className="gap-2">
          {permission === 'denied' ? (
            <Notice
              action={
                <Button
                  accessibilityHint="Opens this app's page in Android Settings."
                  onPress={() => Linking.openSettings().catch(() => undefined)}
                  size="md"
                  variant="secondary"
                >
                  Open settings
                </Button>
              }
              body="Your tokens are still checked in the background, but Token X-ray can't alert you while notifications are off."
              className="mb-3"
              icon="bell"
              title={NOTIFICATIONS_OFF}
            />
          ) : null}
          {permission === 'undetermined' ? (
            <Notice
              action={
                <Button
                  onPress={() => {
                    askForAlertsOnce()
                      .catch(() => undefined)
                      .finally(refreshPermission)
                  }}
                  size="md"
                  variant="secondary"
                >
                  Turn on notifications
                </Button>
              }
              body="Token X-ray checks your tokens in the background and alerts you if one takes a turn for the worse."
              className="mb-3"
              icon="bell"
              title={NOTIFICATIONS_OFF}
            />
          ) : null}

          <Text accessibilityRole="header" variant="overline">
            {`Watching ${entries.length} of ${MAX_WATCHED}`}
          </Text>
          <View className="overflow-hidden rounded-xl border border-line bg-surface">
            {entries.map((entry, index) => (
              <Animated.View entering={listEntering(index)} key={entry.address}>
                <WatchRow
                  divider={index > 0}
                  entry={entry}
                  now={now}
                  onOpen={() => open(entry.address)}
                  onRemove={() => stopWatching(entry)}
                />
              </Animated.View>
            ))}
          </View>
          {/* The rows show GeckoTerminal data (names, liquidity, red flags), so they carry its credit. */}
          <GeckoTerminalCredit className="mt-2" />
        </View>
      )}

      <WatchToolsSheet onClose={() => setToolsOpen(false)} visible={toolsOpen} />
    </Screen>
  )
}
