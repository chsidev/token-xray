import { transact, useAuthorization, useMobileWallet, type SignInPayload } from '@wallet-ui/react-native-kit'
import type { PropsWithChildren } from 'react'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { useWalletSignIn } from '@/features/wallet/data-access/use-wallet-sign-in'
import { AuthContext, type Auth } from '@/features/wallet/use-auth'
import { describeWalletError, WALLET_NOT_FOUND } from '@/features/wallet/util/describe-wallet-error'
import { formatError } from '@/features/wallet/util/format-error'
import { hasWalletApp } from '@/features/wallet/util/has-wallet-app'
import { withoutRetryAfterDecline } from '@/features/wallet/util/without-retry-after-decline'

// Shown inside the wallet app's approval screen.
const SIGN_IN_STATEMENT =
  'Sign in to Token X-ray to check the tokens in this wallet. Signing in cannot move your funds.'

/**
 * Holds the one sign-in attempt for the app. A screen that calls `useAuth()` sees an attempt started from any
 * other screen, and its error, instead of keeping its own copy.
 */
export function AuthProvider({ children }: PropsWithChildren) {
  return <AuthContext.Provider value={useAuthState()}>{children}</AuthContext.Provider>
}

function useAuthState(): Auth {
  const wallet = useMobileWallet()
  // The same authorization store wallet.signIn() uses, so the account it saves is the one every screen reads.
  const { authorizeSessionWithSignIn } = useAuthorization({
    chain: wallet.chain,
    identity: wallet.identity,
    store: wallet.store,
  })
  const { cluster } = useAppCluster()
  const account = wallet.account ?? null

  async function signInWithWallet(payload: SignInPayload) {
    try {
      // wallet.signIn(), except that a decline ends it: without the guard wallet-ui asks the wallet a second time.
      return await transact((session) => authorizeSessionWithSignIn(withoutRetryAfterDecline(session), payload))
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
    if (isPending) {
      return
    }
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
