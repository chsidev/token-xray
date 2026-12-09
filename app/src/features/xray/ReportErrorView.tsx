import { useEffect, useState } from 'react'
import { View } from 'react-native'

import type { ApiErrorKind } from '@/api/errors'
import { errorCopy } from '@/features/xray/error-copy'
import { Button } from '@/theme/components/Button'
import { EmptyState } from '@/theme/components/EmptyState'
import { Screen } from '@/theme/components/Screen'
import { Text } from '@/theme/components/Text'

/** Used when a 429 comes without a usable Retry-After. */
const DEFAULT_RETRY_AFTER_SEC = 30

export type ReportErrorViewProps = {
  address: string
  /** When the failure happened (ms since epoch); the rate-limit countdown runs from here. */
  failedAt: number
  kind: ApiErrorKind
  onBack: () => void
  onRetry: () => void
  /** For `rate_limited`: the Worker's Retry-After, in seconds. */
  retryAfterSec?: number
}

/** A check that couldn't finish: what happened in plain words, and the one thing to do next. */
export function ReportErrorView({ address, failedAt, kind, onBack, onRetry, retryAfterSec }: ReportErrorViewProps) {
  const copy = errorCopy(kind, address)
  const retryAt = failedAt + (retryAfterSec ?? DEFAULT_RETRY_AFTER_SEC) * 1000

  return (
    <Screen contentClassName="justify-center" edges={['bottom']}>
      <EmptyState
        actions={
          kind === 'invalid' || kind === 'not_found' ? (
            <Button onPress={onBack}>{kind === 'invalid' ? 'Go back' : 'Check another token'}</Button>
          ) : kind === 'rate_limited' ? (
            <RetryCountdown onRetry={onRetry} retryAt={retryAt} />
          ) : (
            <Button icon="xray" onPress={onRetry}>
              Retry
            </Button>
          )
        }
        body={copy.body}
        icon={copy.icon}
        title={copy.title}
      />
    </Screen>
  )
}

/** Whole seconds left until `deadline`, ticking once a second until it reaches 0. */
function useSecondsLeft(deadline: number): number {
  const [now, setNow] = useState(() => Date.now())
  const left = Math.max(0, Math.ceil((deadline - now) / 1000))

  useEffect(() => {
    if (left === 0) {
      return
    }
    // Wake on the next whole-second boundary so the number never skips or stalls.
    const timer = setTimeout(() => setNow(Date.now()), (deadline - now) % 1000 || 1000)
    return () => clearTimeout(timer)
  }, [deadline, left, now])

  return left
}

function RetryCountdown({ onRetry, retryAt }: { onRetry: () => void; retryAt: number }) {
  const left = useSecondsLeft(retryAt)
  const ready = left === 0

  return (
    <View className="gap-4">
      {/* The number itself isn't announced every second; only the moment it's ready is. */}
      <Text
        accessibilityLiveRegion={ready ? 'polite' : 'none'}
        className="text-center"
        tone={ready ? 'green' : 'ink-2'}
        variant="mono"
      >
        {ready ? 'You can try again now.' : `Try again in ${left} s`}
      </Text>
      <Button
        accessibilityHint={ready ? undefined : `Available in ${left} seconds.`}
        disabled={!ready}
        icon="xray"
        onPress={onRetry}
      >
        Retry
      </Button>
    </View>
  )
}
