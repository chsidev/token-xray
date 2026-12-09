import { describe, expect, it, vi } from 'vitest'

import { describeWalletError } from '@/features/wallet/util/describe-wallet-error'
import { isAuthorizationDeclined, withoutRetryAfterDecline } from '@/features/wallet/util/without-retry-after-decline'

/** What MWA rejects with when the person taps Decline in the wallet app (ERROR_AUTHORIZATION_FAILED). */
const declined = () => Object.assign(new Error('authorization request failed'), { code: -1 })

type Request = { auth_token?: string; chain: string; identity: { name: string } }
const request = (authToken?: string): Request => ({
  chain: 'solana:mainnet',
  identity: { name: 'Token X-ray' },
  ...(authToken ? { auth_token: authToken } : {}),
})

/** A wallet session whose authorize answers from a script, one entry per call. */
function session(answers: (() => Promise<unknown>)[]) {
  const authorize = vi.fn((_request: Request) => {
    const next = answers.shift()
    if (!next) {
      throw new Error('the wallet was asked more times than scripted')
    }
    return next()
  })
  const signMessages = vi.fn(async () => ['signed'])
  return { authorize, signMessages }
}

/**
 * wallet-ui's authorizeSessionWithSignIn, reduced to its control flow: on ERROR_AUTHORIZATION_FAILED it asks the
 * wallet again, without the auth token, in the same session. That second ask is the second prompt.
 */
async function libraryRetryFlow(wallet: { authorize: (r: Request) => Promise<unknown> }, authToken?: string) {
  try {
    return await wallet.authorize(request(authToken))
  } catch (error) {
    if (isAuthorizationDeclined(error)) {
      return await wallet.authorize(request())
    }
    throw error
  }
}

describe('isAuthorizationDeclined', () => {
  it("recognises MWA's ERROR_AUTHORIZATION_FAILED, by number or string", () => {
    expect(isAuthorizationDeclined(declined())).toBe(true)
    expect(isAuthorizationDeclined({ code: '-1' })).toBe(true)
  })

  it('ignores every other failure', () => {
    for (const error of [
      new Error('x'),
      { code: -2 },
      { code: 'ERROR_ASSOCIATION_CANCELLED' },
      null,
      'no',
      undefined,
    ]) {
      expect(isAuthorizationDeclined(error)).toBe(false)
    }
  })
})

describe('withoutRetryAfterDecline', () => {
  it('asks the wallet once when the person declines: the library’s retry never reaches the wallet', async () => {
    const wallet = session([() => Promise.reject(declined())])
    const error = await libraryRetryFlow(withoutRetryAfterDecline(wallet)).catch((e: unknown) => e)
    expect(wallet.authorize).toHaveBeenCalledTimes(1)
    // The person still hears that they cancelled, not that something broke.
    expect(describeWalletError(error).kind).toBe('cancelled')
  })

  it('rejects the retry with the very decline the wallet sent', async () => {
    const decline = declined()
    const guarded = withoutRetryAfterDecline(session([() => Promise.reject(decline)]))
    await expect(guarded.authorize(request())).rejects.toBe(decline)
    await expect(guarded.authorize(request())).rejects.toBe(decline)
  })

  it('still lets the library retry a stale saved token, which is what its retry is for', async () => {
    const wallet = session([() => Promise.reject(declined()), () => Promise.resolve({ auth_token: 'fresh' })])
    await expect(libraryRetryFlow(withoutRetryAfterDecline(wallet), 'stale')).resolves.toEqual({ auth_token: 'fresh' })
    expect(wallet.authorize).toHaveBeenCalledTimes(2)
    expect(wallet.authorize.mock.calls[1]?.[0]).not.toHaveProperty('auth_token')
  })

  it('stops after a decline of that retry too (at most one prompt after a stale token)', async () => {
    const wallet = session([() => Promise.reject(declined()), () => Promise.reject(declined())])
    const guarded = withoutRetryAfterDecline(wallet)
    await expect(libraryRetryFlow(guarded, 'stale')).rejects.toMatchObject({ code: -1 })
    await expect(guarded.authorize(request())).rejects.toMatchObject({ code: -1 })
    expect(wallet.authorize).toHaveBeenCalledTimes(2)
  })

  it('passes an approval straight through', async () => {
    const wallet = session([() => Promise.resolve({ accounts: [], auth_token: 't' })])
    await expect(libraryRetryFlow(withoutRetryAfterDecline(wallet))).resolves.toEqual({ accounts: [], auth_token: 't' })
    expect(wallet.authorize).toHaveBeenCalledTimes(1)
  })

  it('leaves other failures alone, so a later request in the session still reaches the wallet', async () => {
    const broken = Object.assign(new Error('timeout'), { code: 'ERROR_SESSION_TIMEOUT' })
    const wallet = session([() => Promise.reject(broken), () => Promise.resolve({ auth_token: 't' })])
    const guarded = withoutRetryAfterDecline(wallet)
    await expect(guarded.authorize(request())).rejects.toBe(broken)
    await expect(guarded.authorize(request())).resolves.toEqual({ auth_token: 't' })
  })

  it('passes every other wallet method through untouched', async () => {
    const wallet = session([])
    const guarded = withoutRetryAfterDecline(wallet)
    await expect(guarded.signMessages()).resolves.toEqual(['signed'])
    expect(wallet.signMessages).toHaveBeenCalledTimes(1)
  })
})
