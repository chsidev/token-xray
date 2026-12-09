import { useMutation } from '@tanstack/react-query'
import type { SignInOutput, SignInPayload, SolanaClusterId } from '@wallet-ui/react-native-kit'

import { createSignInSession } from '@/features/wallet/util/create-sign-in-session'
import { executeWalletSignIn } from '@/features/wallet/util/execute-wallet-sign-in'

export function useWalletSignIn({
  cluster,
  signIn,
}: {
  cluster: SolanaClusterId
  signIn: (signInPayload: SignInPayload) => Promise<SignInOutput>
}) {
  return useMutation({
    mutationFn: (statement: string) =>
      executeWalletSignIn({
        cluster,
        session: createSignInSession(),
        signIn,
        statement,
      }),
  })
}
