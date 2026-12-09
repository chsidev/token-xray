import type { Account } from '@wallet-ui/react-native-kit'
import { createContext, useContext } from 'react'

import type { WalletError } from '@/features/wallet/util/describe-wallet-error'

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
   * Does nothing while an attempt is already waiting on the wallet app.
   */
  signIn(): Promise<void>
}

/** One sign-in state for the whole app, so every screen sees the same pending attempt and the same error. */
export const AuthContext = createContext<Auth | null>(null)

export function useAuth(): Auth {
  const auth = useContext(AuthContext)
  if (!auth) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return auth
}
