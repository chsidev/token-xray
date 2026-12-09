import { extractCandidates, plural, type Candidate } from '@xray/shared'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { resolveText } from '@/features/input/candidate-action'
import { CandidateRow } from '@/features/input/CandidateRow'
import { RecentChecks } from '@/features/input/RecentChecks'
import { WalletChip } from '@/features/wallet/ui/WalletChip'
import { ActionRow } from '@/theme/components/ActionRow'
import { BrandMark } from '@/theme/components/BrandMark'
import { Button } from '@/theme/components/Button'
import { Card } from '@/theme/components/Card'
import { KeyboardRoom } from '@/theme/components/KeyboardRoom'
import { Screen } from '@/theme/components/Screen'
import { Text } from '@/theme/components/Text'
import { TextField } from '@/theme/components/TextField'

const SOURCES_HINT = 'An address, or a link from DexScreener, GeckoTerminal, Birdeye, pump.fun, Solscan or Jupiter.'

export function HomeScreen() {
  const router = useRouter()
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  // Set when the text holds several addresses: the person picks which one to X-ray.
  const [choices, setChoices] = useState<Candidate[] | null>(null)
  const found = extractCandidates(input).length
  const hasInput = input.trim().length > 0
  const hint = !hasInput ? SOURCES_HINT : found > 0 ? `Found ${plural(found, 'address', 'addresses')}.` : undefined

  function open(address: string) {
    router.push({ params: { address }, pathname: '/result/[address]' })
  }

  function check() {
    if (!hasInput) {
      return
    }
    const outcome = resolveText(input)
    setError(outcome.kind === 'none' ? 'No Solana token address found.' : null)
    setChoices(outcome.kind === 'many' ? outcome.candidates : null)
    if (outcome.kind === 'one') {
      open(outcome.address)
    }
  }

  return (
    <KeyboardRoom>
      <Screen contentClassName="gap-6">
        {/* With large system text the wallet chip drops under the name instead of covering it. */}
        <View className="flex-row flex-wrap items-center justify-between gap-3 pt-2">
          <View accessibilityRole="header" accessible className="grow flex-row items-center gap-2.5">
            <BrandMark size={28} />
            <Text numberOfLines={1} variant="heading">
              Token X-ray
            </Text>
          </View>
          <WalletChip />
        </View>

        <View className="gap-3">
          <Text tone="accent" variant="overline">
            Solana token check
          </Text>
          <Text variant="display">Spot the red flags in any Solana token.</Text>
          <Text>Paste an address or scan a QR code. Answers in plain words, from public on-chain data.</Text>
        </View>

        <Card padding="lg">
          <TextField
            error={error}
            hint={hint}
            label="Token address or link"
            mono
            multiline
            onChangeText={(text) => {
              setInput(text)
              setError(null)
              setChoices(null)
            }}
            onSubmitEditing={check}
            placeholder="Paste a Solana address"
            returnKeyType="go"
            submitBehavior="blurAndSubmit"
            value={input}
          />
          {choices ? (
            <View accessibilityLiveRegion="polite" className="gap-2">
              <Text tone="ink" variant="label">
                Pick the one to X-ray
              </Text>
              {choices.map((candidate) => (
                <CandidateRow candidate={candidate} key={candidate.address} onPress={() => open(candidate.address)} />
              ))}
            </View>
          ) : (
            // While the choices are up, each row is the way forward; editing the text brings the button back.
            <Button disabled={!hasInput} icon="xray" onPress={check}>
              X-ray this token
            </Button>
          )}
        </Card>

        <ActionRow
          accessibilityHint="Opens the QR code scanner."
          icon="scan"
          onPress={() => router.push('/scan')}
          subtitle="Point your camera at a token's code"
          title="Scan a QR code"
        />

        <RecentChecks onOpen={open} />
      </Screen>
    </KeyboardRoom>
  )
}
