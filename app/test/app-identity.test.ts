import { afterEach, describe, expect, it, vi } from 'vitest'

import { APP_DOMAIN, APP_IDENTITY } from '@/features/wallet/util/app-identity'
import { createSignInPayload } from '@/features/wallet/util/create-sign-in-payload'

const WORKER = 'https://token-xray.xray-worker.workers.dev'

const session = { issuedAt: new Date('2026-12-10T08:00:00Z'), nonce: 'n0nce123', requestId: 'req-1' }

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('the identity the app shows wallets', () => {
  it("is the Worker's https origin, which can publish Digital Asset Links for the app", () => {
    expect(APP_IDENTITY.name).toBe('Token X-ray')
    expect(APP_IDENTITY.uri).toBe(WORKER)
  })

  it('carries an icon relative to that origin, which the Worker serves at /icon.png', () => {
    expect(APP_IDENTITY.icon).toBe('icon.png')
    expect(new URL(APP_IDENTITY.icon ?? '', APP_IDENTITY.uri).href).toBe(`${WORKER}/icon.png`)
  })

  it('signs in with the same host as its Sign In With Solana domain, so the two never disagree', () => {
    const payload = createSignInPayload({ cluster: 'solana:mainnet', session, statement: 'Sign in to Token X-ray' })
    expect(APP_DOMAIN).toBe('token-xray.xray-worker.workers.dev')
    expect(payload.domain).toBe(APP_DOMAIN)
    expect(payload.domain).toBe(new URL(APP_IDENTITY.uri ?? '').host)
  })

  it("names the identity's https origin as the sign-in uri too, not the app's own tokenxray:// scheme", () => {
    const payload = createSignInPayload({ cluster: 'solana:mainnet', session, statement: 'Sign in to Token X-ray' })
    expect(payload.uri).toBe(APP_IDENTITY.uri)
    expect(new URL(payload.uri ?? '').host).toBe(payload.domain)
  })

  it('lists no resources: the request names only the origin a wallet can check', () => {
    const payload = createSignInPayload({ cluster: 'solana:mainnet', session, statement: 'Sign in to Token X-ray' })
    expect(payload).not.toHaveProperty('resources')
    expect(JSON.stringify(payload)).not.toContain('tokenxray:')
  })

  it('is the Worker the app calls when EXPO_PUBLIC_API_URL is left empty, written in one place', async () => {
    vi.stubEnv('EXPO_PUBLIC_API_URL', '')
    vi.resetModules()
    const { API_URL } = await import('@/lib/env')
    const identity = await import('@/features/wallet/util/app-identity')
    expect(API_URL).toBe(identity.APP_IDENTITY.uri)
  })

  it('stays the live Worker when a developer points the app at a local one, since only it can vouch for the app', async () => {
    vi.stubEnv('EXPO_PUBLIC_API_URL', 'http://localhost:8787')
    vi.resetModules()
    const { API_URL } = await import('@/lib/env')
    const identity = await import('@/features/wallet/util/app-identity')
    expect(API_URL).toBe('http://localhost:8787')
    expect(identity.APP_IDENTITY.uri).toBe(WORKER)
    expect(identity.APP_DOMAIN).toBe('token-xray.xray-worker.workers.dev')
  })
})
