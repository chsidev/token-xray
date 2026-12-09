import { Linking } from 'react-native'

/**
 * Whether any installed app can take a Mobile Wallet Adapter hand-off. MWA opens a `solana-wallet:` VIEW
 * intent; the `<queries>` entry the MWA library merges into the manifest lets Android answer this.
 *
 * Needed because with no wallet installed the MWA native module can reject with "Local association
 * cancelled by user" before its "no wallet found" error, which would read as the person cancelling.
 */
export async function hasWalletApp(): Promise<boolean> {
  try {
    return await Linking.canOpenURL('solana-wallet:/v1/associate/local')
  } catch {
    // Can't tell: assume a wallet exists and keep the original error.
    return true
  }
}
