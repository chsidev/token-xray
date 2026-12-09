import { isSolanaAddress } from '@xray/shared'
import { useCallback, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useGoBack } from '@/features/shell/use-go-back'
import { ReportErrorView } from '@/features/xray/ReportErrorView'
import { ReportView } from '@/features/xray/ReportView'
import { ScanningView } from '@/features/xray/ScanningView'
import { useReport } from '@/features/xray/useReport'
import { TopBar } from '@/theme/components/TopBar'
import { motion } from '@/theme/tokens'

/**
 * The X-ray for one address: the scan, then the report or what went wrong. The top bar stays put while the
 * scan cross-fades into the answer underneath it.
 */
export function ResultScreen({ address }: { address: string }) {
  const goBack = useGoBack()
  const insets = useSafeAreaInsets()
  const isValid = isSolanaAddress(address)
  const { error, errorAt, isLoading, report, retry, verdict } = useReport(address)
  // Each scan is a fresh ScanningView, so a retry replays the whole scan, minimum time included.
  const [scan, setScan] = useState({ id: 0, revealed: false })
  const reveal = useCallback(() => setScan((s) => ({ ...s, revealed: true })), [])

  function retryScan() {
    setScan((s) => ({ id: s.id + 1, revealed: false }))
    retry()
  }

  let body: ReactNode = null
  if (!isValid) {
    body = <ReportErrorView address={address} failedAt={0} kind="invalid" onBack={goBack} onRetry={goBack} />
  } else if (scan.revealed && report && verdict) {
    body = <ReportView report={report} verdict={verdict} />
  } else if (scan.revealed && error) {
    body = (
      <ReportErrorView
        address={address}
        failedAt={errorAt}
        kind={error.kind}
        onBack={goBack}
        onRetry={retryScan}
        retryAfterSec={error.retryAfterSec}
      />
    )
  }

  return (
    <View className="flex-1 bg-ground" style={{ paddingTop: insets.top }}>
      <TopBar onAction={goBack} />
      <View className="flex-1">
        {body ? (
          <Animated.View
            entering={isValid ? FadeIn.duration(motion.base) : undefined}
            key={scan.id}
            style={styles.fill}
          >
            {body}
          </Animated.View>
        ) : null}
        {isValid && !scan.revealed ? (
          <Animated.View
            entering={scan.id > 0 ? FadeIn.duration(motion.base) : undefined}
            exiting={FadeOut.duration(motion.base)}
            key={`scan-${scan.id}`}
            style={styles.overlay}
          >
            <ScanningView address={address} complete={!isLoading} onDone={reveal} />
          </Animated.View>
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  overlay: { bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 },
})
