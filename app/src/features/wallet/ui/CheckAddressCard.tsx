import { isSolanaAddress } from '@xray/shared'
import { useState } from 'react'
import { View } from 'react-native'

import { CHECK_ANY_BODY, INVALID_WALLET_ADDRESS } from '@/features/wallet/wallet-copy'
import { Button } from '@/theme/components/Button'
import { Card } from '@/theme/components/Card'
import { Text } from '@/theme/components/Text'
import { TextField } from '@/theme/components/TextField'

export type CheckAddressCardProps = {
  /** Called with a well-formed address. It is shown, never stored. */
  onCheck: (address: string) => void
  /** The screen's one cyan call to action, when nothing else on the screen is. */
  primary: boolean
}

/** "Check any wallet address": see any wallet's tokens without signing in to it. */
export function CheckAddressCard({ onCheck, primary }: CheckAddressCardProps) {
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const address = input.trim()

  function submit() {
    if (!address) {
      return
    }
    if (!isSolanaAddress(address)) {
      setError(INVALID_WALLET_ADDRESS)
      return
    }
    setInput('')
    setError(null)
    onCheck(address)
  }

  return (
    <Card padding="lg">
      <View className="gap-2">
        <Text variant="heading">Check any wallet address</Text>
        <Text>{CHECK_ANY_BODY}</Text>
      </View>
      <TextField
        error={error}
        label="Wallet address"
        mono
        // Wraps, so the whole address (and the placeholder, at large text sizes) stays readable.
        multiline
        onChangeText={(text) => {
          setInput(text)
          setError(null)
        }}
        onSubmitEditing={submit}
        placeholder="Paste a Solana wallet address"
        returnKeyType="go"
        submitBehavior="blurAndSubmit"
        value={input}
      />
      <Button disabled={!address} icon="search" onPress={submit} variant={primary ? 'primary' : 'secondary'}>
        Check this wallet
      </Button>
    </Card>
  )
}
