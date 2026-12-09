import { extractCandidates, plural } from '@xray/shared'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { ActionRow } from '@/theme/components/ActionRow'
import { BrandMark } from '@/theme/components/BrandMark'
import { Button } from '@/theme/components/Button'
import { Card } from '@/theme/components/Card'
import { Screen } from '@/theme/components/Screen'
import { Text } from '@/theme/components/Text'
import { TextField } from '@/theme/components/TextField'

const SOURCES_HINT = 'An address, or a link from DexScreener, GeckoTerminal, Birdeye, pump.fun, Solscan or Jupiter.'

export function HomeScreen() {
  const router = useRouter()
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const candidates = extractCandidates(input)
  const hasInput = input.trim().length > 0
  const hint = !hasInput
    ? SOURCES_HINT
    : candidates.length > 0
      ? `Found ${plural(candidates.length, 'address', 'addresses')}.`
      : undefined

  function check() {
    const [first] = candidates
    if (!first) {
      setError("We couldn't find a Solana address in that.")
      return
    }
    setError(null)
    router.push({ params: { address: first.address }, pathname: '/result/[address]' })
  }

  return (
    <Screen contentClassName="gap-6">
      <View accessibilityRole="header" accessible className="flex-row items-center gap-2.5 pt-2">
        <BrandMark size={28} />
        <Text variant="heading">Token X-ray</Text>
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
          }}
          onSubmitEditing={check}
          placeholder="Paste a Solana address"
          returnKeyType="go"
          submitBehavior="blurAndSubmit"
          value={input}
        />
        <Button disabled={!hasInput} icon="xray" onPress={check}>
          X-ray this token
        </Button>
      </Card>

      <ActionRow
        accessibilityHint="Opens the QR code scanner."
        icon="scan"
        onPress={() => router.push('/scan')}
        subtitle="Point your camera at a token's code"
        title="Scan a QR code"
      />
    </Screen>
  )
}
