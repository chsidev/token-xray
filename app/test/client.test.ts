import { afterEach, describe, expect, it, vi } from 'vitest'

import { getReport, isXrayReport, postPrices, postSnapshots } from '@/api/client'
import { ApiClientError, isRetryable, kindForStatus, parseRetryAfter, type ApiErrorKind } from '@/api/errors'
import { API_URL } from '@/lib/env'

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

const report = {
  address: USDC,
  community: { susReports: 0 },
  fetchedAt: '2026-12-09T12:00:00Z',
  liquidity: {
    oldestPoolCreatedAt: null,
    poolCount: 0,
    topPool: null,
    totalReserveUsd: null,
    tx: { h1: null, h24: null },
  },
  partial: [],
  resolvedFrom: 'token',
  security: {},
  token: { change24hPct: null, coingeckoCoinId: null, imageUrl: null, name: 'USD Coin', priceUsd: 1, symbol: 'USDC' },
}

function respond(status: number, body: unknown, headers: Record<string, string> = {}) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => {
    const text = typeof body === 'string' ? body : JSON.stringify(body)
    return new Response(text, { headers: { 'content-type': 'application/json', ...headers }, status })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function failure(promise: Promise<unknown>): Promise<ApiClientError> {
  try {
    await promise
  } catch (e) {
    expect(e).toBeInstanceOf(ApiClientError)
    return e as ApiClientError
  }
  throw new Error('expected a failure')
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('kindForStatus', () => {
  it.each<[number, ApiErrorKind]>([
    [400, 'invalid'],
    [404, 'not_found'],
    [429, 'rate_limited'],
    [500, 'upstream'],
    [502, 'upstream'],
    [503, 'upstream'],
    [418, 'upstream'],
  ])('%i -> %s', (status, kind) => {
    expect(kindForStatus(status)).toBe(kind)
  })
})

describe('parseRetryAfter', () => {
  it('reads whole seconds', () => {
    expect(parseRetryAfter('30')).toBe(30)
    expect(parseRetryAfter(' 60 ')).toBe(60)
  })
  it('reads an HTTP date relative to now', () => {
    const now = Date.parse('2026-12-09T12:00:00Z')
    expect(parseRetryAfter('Wed, 09 Dec 2026 12:00:45 GMT', now)).toBe(45)
    expect(parseRetryAfter('Wed, 09 Dec 2026 11:59:00 GMT', now)).toBe(0)
  })
  it('ignores missing or unreadable values', () => {
    expect(parseRetryAfter(null)).toBeUndefined()
    expect(parseRetryAfter('')).toBeUndefined()
    expect(parseRetryAfter('soon')).toBeUndefined()
    expect(parseRetryAfter('-5')).toBeUndefined()
  })
})

describe('isRetryable', () => {
  it('retries only upstream and offline', () => {
    expect(isRetryable(new ApiClientError('upstream'))).toBe(true)
    expect(isRetryable(new ApiClientError('offline'))).toBe(true)
    expect(isRetryable(new ApiClientError('invalid'))).toBe(false)
    expect(isRetryable(new ApiClientError('not_found'))).toBe(false)
    expect(isRetryable(new ApiClientError('rate_limited'))).toBe(false)
    expect(isRetryable(new Error('boom'))).toBe(false)
  })
})

describe('getReport', () => {
  it('GETs the report from the Worker without any key', async () => {
    const fetchMock = respond(200, report)
    await expect(getReport(USDC)).resolves.toEqual(report)
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe(`${API_URL}/v1/xray/${USDC}`)
    const headers = new Headers(init?.headers)
    expect([...headers.keys()]).toEqual(['accept'])
    expect(init?.signal).toBeInstanceOf(AbortSignal)
  })

  it.each<[number, string, ApiErrorKind]>([
    [400, 'invalid_address', 'invalid'],
    [400, 'invalid_request', 'invalid'],
    [404, 'not_found', 'not_found'],
    [500, 'internal', 'upstream'],
    [502, 'upstream', 'upstream'],
  ])('maps HTTP %i {error: %s} to %s', async (status, code, kind) => {
    respond(status, { error: code })
    const error = await failure(getReport(USDC))
    expect(error.kind).toBe(kind)
    expect(error.status).toBe(status)
    expect(error.retryAfterSec).toBeUndefined()
  })

  it('maps 429 to rate_limited with Retry-After', async () => {
    respond(429, { error: 'rate_limited' }, { 'retry-after': '30' })
    const error = await failure(getReport(USDC))
    expect(error.kind).toBe('rate_limited')
    expect(error.retryAfterSec).toBe(30)
  })

  it('maps 429 without Retry-After to rate_limited with no wait', async () => {
    respond(429, { error: 'rate_limited' })
    const error = await failure(getReport(USDC))
    expect(error.kind).toBe('rate_limited')
    expect(error.retryAfterSec).toBeUndefined()
  })

  it('maps a network failure to offline', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Network request failed')
      }),
    )
    const error = await failure(getReport(USDC))
    expect(error.kind).toBe('offline')
    expect(error.cause).toBeInstanceOf(TypeError)
  })

  it('gives up after 15 s and calls it offline', async () => {
    // Stand in for the 15 s timer firing: the timeout signal is already aborted.
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation(() => AbortSignal.abort(new DOMException('timed out', 'TimeoutError')))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        init?.signal?.throwIfAborted()
        return new Response('{}')
      }),
    )
    const error = await failure(getReport(USDC, new AbortController().signal))
    expect(timeout).toHaveBeenCalledWith(15_000)
    expect(error.kind).toBe('offline')
    timeout.mockRestore()
  })

  it("rethrows the caller's own abort instead of calling it offline", async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
          }),
      ),
    )
    const controller = new AbortController()
    const pending = getReport(USDC, controller.signal)
    controller.abort()
    await expect(pending).rejects.not.toBeInstanceOf(ApiClientError)
  })

  it('maps a 200 that is not JSON to upstream', async () => {
    respond(200, '<html>oops</html>')
    expect((await failure(getReport(USDC))).kind).toBe('upstream')
  })

  it.each([
    ['an array', []],
    ['an error body', { error: 'internal' }],
    ['a report without security', { ...report, security: undefined }],
    ['a report without partial', { ...report, partial: undefined }],
    ['a report without liquidity', { ...report, liquidity: null }],
    ['a report with no token name', { ...report, token: { ...report.token, name: 1 } }],
  ])('maps a 200 with %s to upstream', async (_what, body) => {
    respond(200, body)
    expect((await failure(getReport(USDC))).kind).toBe('upstream')
  })
})

describe('isXrayReport', () => {
  it('accepts the minimal shape', () => {
    expect(isXrayReport(report)).toBe(true)
  })
  it('rejects anything else', () => {
    expect(isXrayReport(null)).toBe(false)
    expect(isXrayReport('report')).toBe(false)
    expect(isXrayReport({ ...report, address: 42 })).toBe(false)
    expect(isXrayReport({ ...report, community: undefined })).toBe(false)
  })
  it('rejects a report from an older Worker that has no liquidity.tx, or a malformed window', () => {
    const { tx: _tx, ...oldLiquidity } = report.liquidity
    expect(isXrayReport({ ...report, liquidity: oldLiquidity })).toBe(false)
    const window = { buys: 3, buyers: 2, sells: 4, sellers: 3 }
    expect(isXrayReport({ ...report, liquidity: { ...report.liquidity, tx: { h1: window, h24: null } } })).toBe(true)
    expect(
      isXrayReport({ ...report, liquidity: { ...report.liquidity, tx: { h1: { buys: 3, sells: 4 }, h24: null } } }),
    ).toBe(false)
  })
})

describe('postSnapshots and postPrices', () => {
  it('POST JSON {addresses} and unwrap the answer', async () => {
    const snapshots = [{ address: USDC, at: 'x', priceUsd: 1, reds: 0, symbol: 'USDC', totalReserveUsd: 1 }]
    const fetchMock = respond(200, { snapshots })
    await expect(postSnapshots([USDC])).resolves.toEqual(snapshots)
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe(`${API_URL}/v1/snapshots`)
    expect(init?.method).toBe('POST')
    expect(new Headers(init?.headers).get('content-type')).toBe('application/json')
    expect(JSON.parse(String(init?.body))).toEqual({ addresses: [USDC] })

    respond(200, { prices: { [USDC]: 1 } })
    await expect(postPrices([USDC])).resolves.toEqual({ [USDC]: 1 })
  })

  it('map a malformed answer to upstream and errors like getReport', async () => {
    respond(200, { nope: true })
    expect((await failure(postSnapshots([USDC]))).kind).toBe('upstream')
    respond(200, { prices: [] })
    expect((await failure(postPrices([USDC]))).kind).toBe('upstream')
    respond(400, { error: 'invalid_request' })
    expect((await failure(postPrices([USDC]))).kind).toBe('invalid')
  })
})
