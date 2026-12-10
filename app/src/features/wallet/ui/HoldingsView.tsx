import { useRouter } from 'expo-router'
import { useState, type ReactNode } from 'react'
import { ActivityIndicator, View } from 'react-native'
import Animated from 'react-native-reanimated'

import { useHoldings, useHoldingsXray } from '@/features/wallet/data-access/use-wallet-holdings'
import { HoldingsError } from '@/features/wallet/holdings'
import { buildWalletView, type HoldingRow } from '@/features/wallet/rank'
import { HoldingsSummary } from '@/features/wallet/ui/HoldingsSummary'
import { OtherHoldingRow, TopHoldingRow } from '@/features/wallet/ui/HoldingRow'
import {
  emptyCopy,
  holdingsErrorCopy,
  loadingCopy,
  pricedNote,
  summaryFor,
  type Perspective,
} from '@/features/wallet/wallet-copy'
import { GeckoTerminalCredit } from '@/features/xray/GeckoTerminalCredit'
import { Button } from '@/theme/components/Button'
import { Card } from '@/theme/components/Card'
import { EmptyState } from '@/theme/components/EmptyState'
import { Text } from '@/theme/components/Text'
import { listEntering } from '@/theme/entering'
import { colors } from '@/theme/tokens'

/** Tokens outside the top few, shown this many at a time: a dust-heavy wallet can hold hundreds. */
const REST_PAGE = 25

export type HoldingsViewProps = {
  /** The wallet address whose tokens to show. */
  owner: string
  perspective: Perspective
}

/**
 * A wallet's tokens: read from the Solana RPC, priced and the most valuable checked through the Worker, then the
 * summary, the checked tokens riskiest first, and everything else. Covers loading, empty and failure states.
 */
export function HoldingsView({ owner, perspective }: HoldingsViewProps) {
  const router = useRouter()
  const holdings = useHoldings(owner)
  const xray = useHoldingsXray(owner, holdings.data, holdings.dataUpdatedAt)
  const [restShown, setRestShown] = useState(REST_PAGE)

  function open(address: string) {
    router.push({ params: { address }, pathname: '/result/[address]' })
  }

  // Once there's a list, a failed background refresh keeps showing it rather than an error.
  if (holdings.data === undefined) {
    if (holdings.isError) {
      const kind = holdings.error instanceof HoldingsError ? holdings.error.kind : 'failed'
      const copy = holdingsErrorCopy(kind, perspective)
      return (
        <EmptyState
          actions={
            copy.retry ? (
              <Button
                icon="xray"
                loading={holdings.isFetching}
                onPress={() => void holdings.refetch()}
                variant="secondary"
              >
                Retry
              </Button>
            ) : undefined
          }
          body={copy.body}
          icon={copy.icon}
          title={copy.title}
        />
      )
    }
    return <Loading text={loadingCopy(perspective)} />
  }

  if (holdings.data.length === 0) {
    const copy = emptyCopy(perspective)
    return (
      <EmptyState
        actions={
          perspective === 'viewed' ? (
            <Button icon="xray" onPress={() => open(owner)} variant="secondary">
              Check it as a token
            </Button>
          ) : undefined
        }
        body={copy.body}
        icon="wallet"
        title={copy.title}
      />
    )
  }

  if (xray.data === undefined && !xray.isError) {
    return <Loading text={loadingCopy(perspective, holdings.data.length)} />
  }

  // An unexpected failure of the whole check reads as prices not loading: the holdings are still listed.
  const view = buildWalletView(holdings.data, xray.data ?? null)
  const note = pricedNote(view, perspective)
  const restTitle =
    view.top.length > 0 ? 'Other tokens' : perspective === 'own' ? 'Your tokens' : 'Tokens in this wallet'
  const rest = view.rest.slice(0, restShown)
  const more = Math.min(REST_PAGE, view.rest.length - rest.length)

  return (
    <View className="gap-5">
      <HoldingsSummary
        onRetry={() => void xray.refetch()}
        perspective={perspective}
        retrying={xray.isFetching}
        summary={summaryFor(view, perspective)}
      />
      {note ? <Text variant="caption">{note}</Text> : null}

      {view.top.length > 0 ? (
        <Section title={`Most valuable (${view.top.length})`}>
          <Rows Row={TopHoldingRow} onOpen={open} rows={view.top} />
        </Section>
      ) : null}

      {view.rest.length > 0 ? (
        <Section caption="Not checked automatically. Tap one to check it." title={`${restTitle} (${view.rest.length})`}>
          <Rows Row={OtherHoldingRow} onOpen={open} rows={rest} />
          {more > 0 ? (
            <Button onPress={() => setRestShown((n) => n + REST_PAGE)} size="md" variant="ghost">
              {`Show ${more} more`}
            </Button>
          ) : null}
        </Section>
      ) : null}

      {/* The rows show GeckoTerminal prices and checks, so they carry its credit. */}
      <GeckoTerminalCredit />
    </View>
  )
}

function Loading({ text }: { text: string }) {
  return (
    <Card padding="lg">
      <View accessibilityLiveRegion="polite" accessible className="min-h-11 flex-row items-center gap-3">
        <ActivityIndicator color={colors.accent} />
        <Text className="flex-1" tone="ink-2" variant="callout">
          {text}
        </Text>
      </View>
    </Card>
  )
}

function Section({ caption, children, title }: { caption?: string; children: ReactNode; title: string }) {
  return (
    <View className="gap-2">
      <Text accessibilityRole="header" variant="overline">
        {title}
      </Text>
      {caption ? <Text variant="caption">{caption}</Text> : null}
      {children}
    </View>
  )
}

type RowComponent = typeof TopHoldingRow

function Rows({ Row, onOpen, rows }: { Row: RowComponent; onOpen: (mint: string) => void; rows: HoldingRow[] }) {
  return (
    <View className="overflow-hidden rounded-xl border border-line bg-surface">
      {rows.map((row, index) => (
        <Animated.View entering={listEntering(index)} key={row.mint}>
          <Row divider={index > 0} onPress={() => onOpen(row.mint)} row={row} />
        </Animated.View>
      ))}
    </View>
  )
}
