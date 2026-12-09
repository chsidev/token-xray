import type { Account, SignInOutput, SignInPayload, SolanaClusterId } from '@wallet-ui/react-native-kit'

import { createSignInPayload } from '@/features/wallet/util/create-sign-in-payload'
import type { WalletSignInSession } from '@/features/wallet/util/create-sign-in-session'

export async function executeWalletSignIn({
  account,
  cluster,
  session,
  signIn,
  statement,
}: {
  /** The account expected to sign. Omit to let the wallet choose (connect and sign in, in one step). */
  account?: Account
  cluster: SolanaClusterId
  session: WalletSignInSession
  signIn: (signInPayload: SignInPayload) => Promise<SignInOutput>
  statement: string
}) {
  const result = await signIn(createSignInPayload({ account, cluster, session, statement }))

  if (account && result.account.address !== account.address) {
    throw new Error('Signed-in account does not match the requested account.')
  }

  return result
}
