import type { Account } from '@wallet-ui/react-native-kit'
import { View } from 'react-native'

import { WalletPill } from '@/features/wallet/ui/WalletPill'
import type { WalletError } from '@/features/wallet/util/describe-wallet-error'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { BrandMark } from '@/theme/components/BrandMark'
import { Icon, type IconName } from '@/theme/components/Icon'
import { IconTile } from '@/theme/components/IconTile'
import { Notice } from '@/theme/components/Notice'
import { Text } from '@/theme/components/Text'
import { colors } from '@/theme/tokens'

const PANEL_HEIGHT = 136
// The scan line's glow: the accent at about 35 % alpha, as on the scan screen.
const GLOW = `0 0 16px 5px ${colors.accent}59`

const FEATURES: readonly { icon: IconName; text: string }[] = [
  { icon: 'share', text: 'Share a link from any app, paste an address or scan a QR code.' },
  { icon: 'xray', text: 'Every check in plain words, with the number behind it and where it came from.' },
  { icon: 'bell', text: 'Watch a token and get an alert if its liquidity or price falls sharply.' },
]

/** Step 1: what Token X-ray does. */
export function WhatItDoesStep() {
  return (
    <View className="gap-6">
      <RadiographPanel />
      <View className="gap-3">
        <Text tone="accent" variant="overline">
          Token X-ray
        </Text>
        <Text variant="display">A second opinion on any Solana token.</Text>
        <Text>See its red flags in plain words: who controls it, the money behind it and who holds it.</Text>
      </View>
      <View className="gap-3">
        {FEATURES.map(({ icon, text }) => (
          <View accessible className="flex-row items-center gap-3.5" key={icon}>
            <IconTile icon={icon} />
            <Text className="flex-1" tone="ink-2" variant="callout">
              {text}
            </Text>
          </View>
        ))}
      </View>
      <Text variant="caption">From public on-chain data. Not financial advice.</Text>
    </View>
  )
}

/** The scan screen's frame in miniature: the mark under a held scan line. Decorative. */
function RadiographPanel() {
  return (
    <View
      accessibilityElementsHidden
      className="items-center justify-center overflow-hidden rounded-2xl border border-accent-line bg-chrome"
      importantForAccessibility="no-hide-descendants"
      style={{ height: PANEL_HEIGHT }}
    >
      {[0.25, 0.5, 0.75].map((at) => (
        <View className="absolute inset-x-0 h-px bg-line" key={at} style={{ top: PANEL_HEIGHT * at }} />
      ))}
      <BrandMark size={56} />
      <View className="absolute inset-x-0 h-0.5 bg-accent" style={{ boxShadow: GLOW, top: PANEL_HEIGHT * 0.62 }} />
    </View>
  )
}

export type ConnectStepProps = {
  account: Account | null
  error: WalletError | null
}

/** Step 2: optionally sign in with a wallet app. The buttons live in the screen's footer. */
export function ConnectStep({ account, error }: ConnectStepProps) {
  if (account) {
    const address = account.address.toString()
    return (
      <View className="gap-6">
        <IconTile icon="wallet" size="lg" />
        <View className="gap-3">
          <WalletPill icon="wallet" label="Signed in" />
          <Text variant="display">Your wallet is connected.</Text>
          <Text accessibilityLabel={`Wallet address ${address}`} tone="ink-2" variant="figure">
            {ellipsify(address)}
          </Text>
          <Text>Open My wallet to see its tokens, riskiest first.</Text>
        </View>
      </View>
    )
  }

  return (
    <View className="gap-6">
      <IconTile icon="wallet" size="lg" />
      <View className="gap-3">
        <Text tone="accent" variant="overline">
          Optional
        </Text>
        <Text variant="display">Check the tokens you hold.</Text>
        <Text>
          Sign in with your wallet app to see which of your tokens have red flags. Signing in only proves the wallet is
          yours. It cannot move your money.
        </Text>
      </View>
      {error ? <Notice body={error.body} title={error.title} /> : null}
      <View className="gap-3">
        <View accessible className="flex-row items-start gap-2.5">
          <View className="pt-0.5">
            <Icon color={colors.faint} name="lock" size={16} />
          </View>
          <Text className="flex-1" variant="caption">
            Token X-ray never asks for your recovery phrase and never asks you to approve a transaction.
          </Text>
        </View>
        <Text variant="caption">Everything else works without a wallet. You can connect later from My wallet.</Text>
      </View>
    </View>
  )
}
