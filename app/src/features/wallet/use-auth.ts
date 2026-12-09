import { useMobileWallet, type Account, type SignInPayload } from '@wallet-ui/react-native-kit'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { useWalletSignIn } from '@/features/wallet/data-access/use-wallet-sign-in'
import { describeWalletError, WALLET_NOT_FOUND, type WalletError } from '@/features/wallet/util/describe-wallet-error'
import { formatError } from '@/features/wallet/util/format-error'
import { hasWalletApp } from '@/features/wallet/util/has-wallet-app'

// Shown inside the wallet app's approval screen.
const SIGN_IN_STATEMENT =
  'Sign in to Token X-ray to check the tokens in this wallet. Signing in cannot move your funds.'

export type Auth = {
  /** The signed-in account, or null. Persists across launches through the wallet adapter's cache. */
  account: Account | null
  disconnect(): Promise<void>
  /** Why the last sign-in didn't complete, in plain words. Cleared by the next attempt. */
  error: WalletError | null
  isSigningIn: boolean
  /**
   * Connect and Sign In With Solana in one wallet round trip (MWA `authorize` with a sign-in payload).
   * Never rejects: a cancelled or failed attempt lands in `error`. Never asks to sign a transaction.
   */
  signIn(): Promise<void>
}

export function useAuth(): Auth {
  const wallet = useMobileWallet()
  const { cluster } = useAppCluster()
  const account = wallet.account ?? null

  async function signInWithWallet(payload: SignInPayload) {
    try {
      return await wallet.signIn(payload)
    } catch (cause) {
      // With no wallet installed MWA may report a cancellation; say what actually happened.
      if (!(await hasWalletApp())) {
        throw Object.assign(new Error('No installed app handles solana-wallet: links', { cause }), {
          code: WALLET_NOT_FOUND,
        })
      }
      throw cause
    }
  }

  const { error, isPending, mutateAsync, reset } = useWalletSignIn({ cluster: cluster.id, signIn: signInWithWallet })

  async function signIn() {
    const wasSignedIn = account !== null
    try {
      await mutateAsync(SIGN_IN_STATEMENT)
    } catch (cause) {
      if (__DEV__) {
        console.info(`wallet sign-in did not complete: ${formatError(cause)}`)
      }
      // A wallet can approve the connection yet return no signature. Don't leave that account looking
      // signed in: forget the half-finished authorization.
      if (!wasSignedIn) {
        await wallet.disconnect().catch(() => undefined)
      }
    }
  }

  async function disconnect() {
    reset()
    await wallet.disconnect()
  }

  return {
    account,
    disconnect,
    error: error ? describeWalletError(error) : null,
    isSigningIn: isPending,
    signIn,
  }
}
