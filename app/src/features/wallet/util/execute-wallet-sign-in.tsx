import type { SignInOutput, SignInPayload, SolanaClusterId } from '@wallet-ui/react-native-kit'

import { createSignInPayload } from '@/features/wallet/util/create-sign-in-payload'
import type { WalletSignInSession } from '@/features/wallet/util/create-sign-in-session'

/** Connect and sign in, in one step: the wallet fills in the account the person picks. */
export function executeWalletSignIn({
  cluster,
  session,
  signIn,
  statement,
}: {
  cluster: SolanaClusterId
  session: WalletSignInSession
  signIn: (signInPayload: SignInPayload) => Promise<SignInOutput>
  statement: string
}): Promise<SignInOutput> {
  return signIn(createSignInPayload({ cluster, session, statement }))
}
