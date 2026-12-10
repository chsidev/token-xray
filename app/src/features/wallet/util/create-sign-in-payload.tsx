import type { SignInPayload, SolanaClusterId } from '@wallet-ui/react-native-kit'
import * as Linking from 'expo-linking'

import { APP_DOMAIN } from '@/features/wallet/util/app-identity'
import type { WalletSignInSession } from '@/features/wallet/util/create-sign-in-session'

export const APP_URI = Linking.createURL('/')
// Long enough to read the request in the wallet app before approving it.
export const EXPIRES_AT_SECONDS = 5 * 60

/** No `address`: the wallet fills in the account the person picks, so connect and sign in are one step. */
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
    resources: [createAppResource('/wallet')],
    statement,
    uri: APP_URI,
    version: '1',
  }
}

function createAppResource(path: string) {
  return `${APP_URI.replace(/\/$/, '')}${path}`
}
