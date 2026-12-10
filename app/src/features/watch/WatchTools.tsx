import { useState } from 'react'
import { View } from 'react-native'

import { checkWatchlist } from '@/features/watch/check'
import { checkNowMessage, simulatedMessage, simulateLiquidityDrop } from '@/features/watch/demo'
import { getAlertPermission } from '@/features/watch/notify'
import { watch } from '@/features/watch/store'
import { Button } from '@/theme/components/Button'
import { Sheet } from '@/theme/components/Sheet'
import { Text } from '@/theme/components/Text'
import { showToast } from '@/theme/toast'

export const CHECK_NOW = 'Check now'
export const SIMULATE_DROP = 'Simulate a liquidity drop'

/** Runs one check now (the background task's own code) and says how it went in a toast. */
export async function checkNowWithToast(): Promise<void> {
  try {
    const outcome = await checkWatchlist()
    const permission = await getAlertPermission().catch(() => null)
    showToast(checkNowMessage(outcome, permission))
  } catch {
    showToast("Couldn't check right now. Try again in a minute.")
  }
}

/** The demo's simulated drop; answers with the line that says what it did. */
export function simulateWithMessage(): string {
  return simulatedMessage(simulateLiquidityDrop(), watch.list().length)
}

export type WatchToolsSheetProps = { onClose: () => void; visible: boolean }

/**
 * The Watchlist's hidden tools, opened by long-pressing the title: run a check now, and (for demos) make the
 * next check find a liquidity drop. They ship in every build.
 */
export function WatchToolsSheet({ onClose, visible }: WatchToolsSheetProps) {
  const [checking, setChecking] = useState(false)
  const [simulated, setSimulated] = useState<string | null>(null)

  function close() {
    setSimulated(null)
    onClose()
  }

  async function checkNow() {
    setChecking(true)
    await checkNowWithToast()
    setChecking(false)
    // Closed after the check, so its toast (and any alert banner) shows on the Watchlist.
    close()
  }

  return (
    <Sheet
      description="Android checks your tokens in the background, at most every 15 minutes."
      onClose={close}
      title="Watchlist checks"
      visible={visible}
    >
      <View className="gap-5">
        <Button
          accessibilityHint="Checks every watched token now and sends any alerts."
          icon="search"
          loading={checking}
          onPress={() => {
            checkNow().catch(() => undefined)
          }}
        >
          {CHECK_NOW}
        </Button>

        <View className="gap-2 border-t border-line pt-5">
          <Text variant="overline">Demo</Text>
          <Button
            accessibilityHint="Demo only. Makes the last check look like it had 3 times the liquidity."
            disabled={checking}
            onPress={() => setSimulated(simulateWithMessage())}
            size="md"
            variant="secondary"
          >
            {SIMULATE_DROP}
          </Button>
          <Text accessibilityLiveRegion="polite" tone={simulated ? 'ink-2' : 'faint'} variant="caption">
            {simulated ??
              'Makes the last check look like it had 3× the liquidity, so the next check sends a real alert.'}
          </Text>
        </View>
      </View>
    </Sheet>
  )
}
