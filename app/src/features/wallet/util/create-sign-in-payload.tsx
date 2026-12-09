import type { Account, SignInPayload, SolanaClusterId } from '@wallet-ui/react-native-kit'
import * as Linking from 'expo-linking'

import type { WalletSignInSession } from '@/features/wallet/util/create-sign-in-session'

export const APP_DOMAIN = 'token-xray'
export const APP_URI = Linking.createURL('/')
// Long enough to read the request in the wallet app before approving it.
export const EXPIRES_AT_SECONDS = 5 * 60

export function createSignInPayload({
  account,
  cluster,
  session,
  statement,
}: {
  /** Omit on first sign-in: the wallet fills in the account the person picks. */
  account?: Account
  cluster: SolanaClusterId
  session: WalletSignInSession
  statement: string
}): SignInPayload {
  const issuedAt = session.issuedAt.toISOString()

  return {
    ...(account ? { address: account.address.toString() } : {}),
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
