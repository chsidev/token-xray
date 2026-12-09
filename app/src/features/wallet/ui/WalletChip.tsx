import type { Address } from '@solana/kit'
import { useRouter } from 'expo-router'
import { Pressable, Text as RNText } from 'react-native'

import { useGetPrimarySkrDomain } from '@/features/wallet/data-access/use-get-primary-skr-domain'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { useAuth } from '@/features/wallet/use-auth'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { Icon } from '@/theme/components/Icon'
import { cx } from '@/theme/cx'
import { colors } from '@/theme/tokens'

/**
 * Home's wallet chip: "Connect wallet" while signed out, the .skr name (else the short address) and a Seeker
 * badge once signed in. Either way it opens My wallet, where signing in is explained before it happens.
 */
export function WalletChip() {
  const auth = useAuth()
  const router = useRouter()
  const openWallet = () => router.navigate('/wallet')

  if (auth.account) {
    return <SignedInChip address={auth.account.address} onPress={openWallet} />
  }
  const label = auth.isSigningIn ? 'Signing in…' : 'Connect wallet'
  return (
    <Chip
      accessibilityHint="Opens My wallet, where you can sign in."
      accessibilityLabel={label}
      label={label}
      onPress={openWallet}
      signedIn={false}
    />
  )
}

function SignedInChip({ address, onPress }: { address: Address; onPress: () => void }) {
  const skrName = useGetPrimarySkrDomain(address).data ?? null
  const isSeeker = useHasSeekerGenesisToken(address).data === true
  const name = skrName ?? ellipsify(address.toString())
  const label = isSeeker ? `${name} · Seeker` : name

  return (
    <Chip
      accessibilityHint="Opens My wallet."
      accessibilityLabel={`Signed in as ${name}${isSeeker ? ', Seeker' : ''}`}
      label={label}
      onPress={onPress}
      signedIn
    />
  )
}

type ChipProps = {
  accessibilityHint: string
  accessibilityLabel: string
  label: string
  onPress: () => void
  signedIn: boolean
}

function Chip({ accessibilityHint, accessibilityLabel, label, onPress, signedIn }: ChipProps) {
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      className={cx(
        'min-h-11 shrink flex-row items-center gap-2 rounded-full border px-3.5',
        signedIn
          ? 'border-accent-line bg-accent-soft active:opacity-85'
          : 'border-line-3 bg-surface active:bg-surface-2',
      )}
      onPress={onPress}
    >
      <Icon color={signedIn ? colors.accent : colors.ink2} name="wallet" size={16} />
      <RNText
        className={cx('shrink font-body-semibold text-label', signedIn ? 'text-accent' : 'text-ink-2')}
        maxFontSizeMultiplier={1.4}
        numberOfLines={1}
      >
        {label}
      </RNText>
    </Pressable>
  )
}
