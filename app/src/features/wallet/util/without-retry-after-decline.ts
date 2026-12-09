/** MWA's JSON-RPC code (ERROR_AUTHORIZATION_FAILED) when the person declines the request in the wallet app. */
const AUTHORIZATION_FAILED = -1

/** True for MWA's "authorization failed": the person tapped Decline (or the wallet refused a saved token). */
export function isAuthorizationDeclined(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === 'object' &&
    'code' in error &&
    String(error.code) === String(AUTHORIZATION_FAILED)
  )
}

type AuthorizeRequest = { auth_token?: unknown }
type AuthorizingWallet = { authorize: (request: never) => Promise<unknown> }

/**
 * Wraps one MWA wallet session so a "no" is final. wallet-ui answers ERROR_AUTHORIZATION_FAILED by asking again
 * without the saved token, which is right for a stale token but, after a real decline, puts a second sign-in
 * prompt in front of the person. Once a request that carried no saved token is declined, any later authorize in
 * the same session rejects with that same decline instead of reaching the wallet. Everything else passes through.
 */
export function withoutRetryAfterDecline<W extends AuthorizingWallet>(wallet: W): W {
  let decline: unknown = null

  async function authorize(request: AuthorizeRequest): Promise<unknown> {
    if (decline !== null) {
      throw decline
    }
    try {
      return await (wallet.authorize as (request: AuthorizeRequest) => Promise<unknown>)(request)
    } catch (error) {
      // With a saved token the failure may only mean the token went stale: leave the retry its one chance.
      if (isAuthorizationDeclined(error) && request.auth_token == null) {
        decline = error
      }
      throw error
    }
  }

  return new Proxy(wallet, {
    get: (target, key, receiver) => (key === 'authorize' ? authorize : Reflect.get(target, key, receiver)),
  })
}
