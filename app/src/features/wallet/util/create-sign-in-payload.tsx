import type { SignInPayload, SolanaClusterId } from '@wallet-ui/react-native-kit'

import { APP_DOMAIN, APP_ORIGIN } from '@/features/wallet/util/app-identity'
import type { WalletSignInSession } from '@/features/wallet/util/create-sign-in-session'

// Long enough to read the request in the wallet app before approving it.
export const EXPIRES_AT_SECONDS = 5 * 60

/**
 * No `address`: the wallet fills in the account the person picks, so connect and sign in are one step.
 *
 * The domain and uri are the identity's own https origin, so every place the request names the app agrees, and a
 * wallet that compares them with the identity finds a match. No `resources`: the request names only that origin,
 * which a wallet can check, and nothing the person would be asked to trust on its own.
 */
export function createSignInPayload({
  cluster,
  session,
  statement,
}: {
  cluster: SolanaClusterId
  session: WalletSignInSession
  statement: string
}): SignInPayload {
  const issuedAt = session.issuedAt.toISOString()

  return {
    chainId: cluster,
    domain: APP_DOMAIN,
    expirationTime: new Date(session.issuedAt.getTime() + EXPIRES_AT_SECONDS * 1000).toISOString(),
    issuedAt,
    nonce: session.nonce,
    notBefore: issuedAt,
    requestId: session.requestId,
    statement,
    uri: APP_ORIGIN,
    version: '1',
  }
}
