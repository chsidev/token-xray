import { useFocusEffect } from 'expo-router'
import { useCallback, useState, type ReactNode } from 'react'
import { BackHandler, KeyboardAvoidingView, View } from 'react-native'

import { CheckAddressCard } from '@/features/wallet/ui/CheckAddressCard'
import { HoldingsView } from '@/features/wallet/ui/HoldingsView'
import { ViewingHeader } from '@/features/wallet/ui/ViewingHeader'
import { WalletAccountCard } from '@/features/wallet/ui/WalletAccountCard'
import { WalletSignInCard } from '@/features/wallet/ui/WalletSignInCard'
import { useAuth } from '@/features/wallet/use-auth'
import { Screen } from '@/theme/components/Screen'
import { Text } from '@/theme/components/Text'

/**
 * My wallet. Signed out: what signing in does, Connect, and "Check any wallet address". Signed in: the wallet and
 * its tokens, riskiest first. An entered address is "Viewing" mode, held in memory only; Back (on screen or the
 * system's) returns to the person's own wallet, or to the signed-out screen.
 */
export function WalletScreen() {
  const auth = useAuth()
  const [viewing, setViewing] = useState<string | null>(null)
  const own = auth.account?.address.toString() ?? null

  const stopViewing = useCallback(() => setViewing(null), [])
  useFocusEffect(
    useCallback(() => {
      if (viewing === null) {
        return
      }
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        stopViewing()
        return true
      })
      return () => subscription.remove()
    }, [stopViewing, viewing]),
  )

  // Entering your own address just shows your wallet.
  function view(address: string) {
    setViewing(address === own ? null : address)
  }

  if (viewing !== null) {
    return (
      <KeyboardRoom>
        {/* Keyed so each address opens scrolled to the top. */}
        <Screen key={`viewing:${viewing}`}>
          <ViewingHeader address={viewing} onBack={stopViewing} />
          <HoldingsView key={viewing} owner={viewing} perspective="viewed" />
          <CheckAddressCard onCheck={view} primary />
        </Screen>
      </KeyboardRoom>
    )
  }

  return (
    <KeyboardRoom>
      <Screen key="own">
        <View className="gap-2 pt-2">
          <Text variant="title">My wallet</Text>
          <Text>Check the tokens you already hold.</Text>
        </View>
        {auth.account && own ? (
          <>
            <WalletAccountCard account={auth.account} onDisconnect={auth.disconnect} />
            <HoldingsView key={own} owner={own} perspective="own" />
            <CheckAddressCard onCheck={view} primary />
          </>
        ) : (
          <>
            <WalletSignInCard error={auth.error} isSigningIn={auth.isSigningIn} onSignIn={() => void auth.signIn()} />
            <CheckAddressCard onCheck={view} primary={false} />
          </>
        )}
      </Screen>
    </KeyboardRoom>
  )
}

/**
 * The address field sits at the bottom of the screen. Edge to edge, Android no longer resizes the window for the
 * keyboard, so this shrinks the screen above it instead, and the scroll view brings the focused field into view.
 */
function KeyboardRoom({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView behavior="padding" className="flex-1 bg-ground">
      {children}
    </KeyboardAvoidingView>
  )
}
