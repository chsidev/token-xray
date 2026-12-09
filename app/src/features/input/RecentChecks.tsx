import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { View } from 'react-native'

import { recent, useRecentChecks } from '@/features/input/recent'
import { RecentRow } from '@/features/input/RecentRow'
import { Button } from '@/theme/components/Button'
import { Sheet } from '@/theme/components/Sheet'
import { Text } from '@/theme/components/Text'

/** The tokens checked on this phone, newest first. Shows nothing until there is one. */
export function RecentChecks({ onOpen }: { onOpen: (address: string) => void }) {
  const entries = useRecentChecks()
  const [confirming, setConfirming] = useState(false)
  // "5 minutes ago" is worked out each time Home comes into view.
  const [now, setNow] = useState(() => new Date())
  useFocusEffect(useCallback(() => setNow(new Date()), []))

  return (
    <>
      {entries.length > 0 ? (
        <View className="gap-2">
          <View className="flex-row items-center justify-between">
            <Text accessibilityRole="header" variant="overline">
              Recent checks
            </Text>
            <Button
              accessibilityHint="Asks before removing the list."
              accessibilityLabel="Clear recent checks"
              className="-mr-3"
              onPress={() => setConfirming(true)}
              size="md"
              variant="ghost"
            >
              Clear
            </Button>
          </View>
          <View className="overflow-hidden rounded-xl border border-line bg-surface">
            {entries.map((entry, index) => (
              <RecentRow
                divider={index > 0}
                entry={entry}
                key={entry.address}
                now={now}
                onPress={() => onOpen(entry.address)}
              />
            ))}
          </View>
        </View>
      ) : null}
      <Sheet
        description="This only removes the list from this phone. You can check any of them again."
        onClose={() => setConfirming(false)}
        title="Clear recent checks?"
        visible={confirming}
      >
        <View className="gap-2">
          <Button
            onPress={() => {
              recent.clear()
              setConfirming(false)
            }}
            variant="secondary"
          >
            Clear the list
          </Button>
          <Button onPress={() => setConfirming(false)} variant="ghost">
            Keep it
          </Button>
        </View>
      </Sheet>
    </>
  )
}
