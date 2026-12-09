import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  getHoldings,
  HoldingsError,
  TOKEN_2022_PROGRAM,
  TOKEN_PROGRAM,
  type HoldingsErrorKind,
} from '@/features/wallet/holdings'

const RPC = 'https://rpc.example.test'
const OWNER = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'
const PYUSD = '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo'
const NFT = 'J1S9H3QjnRtBbbuD4HjPV6RpRhwuk4zKbxsnCHuTgh9w'

type TokenAmount = { amount: string; decimals: number; uiAmount: number | null; uiAmountString: string }

/** A token account as `getTokenAccountsByOwner` with jsonParsed returns it. */
function account(mint: string, tokenAmount: Partial<TokenAmount> & { amount: string; decimals: number }) {
  const ui = Number(tokenAmount.amount) / 10 ** tokenAmount.decimals
  return {
    account: {
      data: {
        parsed: {
          info: {
            isNative: false,
            mint,
            owner: OWNER,
            state: 'initialized',
            tokenAmount: { uiAmount: ui, uiAmountString: String(ui), ...tokenAmount },
          },
          type: 'account',
        },
        program: 'spl-token',
        space: 165,
      },
      executable: false,
      lamports: 2039280,
      owner: TOKEN_PROGRAM,
      rentEpoch: 18446744073709551615,
      space: 165,
    },
    pubkey: '3emsAVdmGKERbHjmGfQ6oZ1e35dkf5iYcS6U4CPKFVaa',
  }
}

const ok = (value: unknown) => ({ id: 1, jsonrpc: '2.0', result: { context: { apiVersion: '2.2.0', slot: 1 }, value } })

type Reply = { status?: number; body: unknown; headers?: Record<string, string> }

/** Answers each program's request with its own reply, and records every request body. */
function rpc(replies: { spl: Reply | (() => never); t22: Reply | (() => never) }) {
  const bodies: { method: string; params: unknown[]; jsonrpc: string }[] = []
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    expect(url).toBe(RPC)
    expect(init?.method).toBe('POST')
    const body = JSON.parse(String(init?.body))
    bodies.push(body)
    const program = body.params?.[1]?.programId
    const reply = program === TOKEN_2022_PROGRAM ? replies.t22 : replies.spl
    if (typeof reply === 'function') {
      return reply()
    }
    const text = typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body)
    return new Response(text, {
      headers: { 'content-type': 'application/json', ...reply.headers },
      status: reply.status ?? 200,
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return { bodies, fetchMock }
}

async function failure(promise: Promise<unknown>): Promise<HoldingsError> {
  try {
    await promise
  } catch (e) {
    expect(e).toBeInstanceOf(HoldingsError)
    return e as HoldingsError
  }
  throw new Error('expected a failure')
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('getHoldings: the request', () => {
  it('asks the RPC for the owner’s token accounts under both token programs, parsed', async () => {
    const { bodies } = rpc({ spl: { body: ok([]) }, t22: { body: ok([]) } })

    await getHoldings(RPC, OWNER)

    expect(bodies).toHaveLength(2)
    const programs = bodies.map((b) => (b.params[1] as { programId: string }).programId).sort()
    expect(programs).toEqual([TOKEN_PROGRAM, TOKEN_2022_PROGRAM].sort())
    for (const body of bodies) {
      expect(body.jsonrpc).toBe('2.0')
      expect(body.method).toBe('getTokenAccountsByOwner')
      expect(body.params[0]).toBe(OWNER)
      expect(body.params[2]).toMatchObject({ encoding: 'jsonParsed' })
    }
  })

  it('uses the two programs’ real addresses', () => {
    expect(TOKEN_PROGRAM).toBe('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
    expect(TOKEN_2022_PROGRAM).toBe('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb')
  })
})

describe('getHoldings: what counts as a holding', () => {
  it('returns an empty list for an empty wallet', async () => {
    rpc({ spl: { body: ok([]) }, t22: { body: ok([]) } })
    await expect(getHoldings(RPC, OWNER)).resolves.toEqual([])
  })

  it('lists SPL Token and Token-2022 holdings with their UI amounts', async () => {
    rpc({
      spl: { body: ok([account(USDC, { amount: '12500000', decimals: 6 })]) },
      t22: { body: ok([account(PYUSD, { amount: '4000000', decimals: 6 })]) },
    })

    await expect(getHoldings(RPC, OWNER)).resolves.toEqual([
      { mint: USDC, uiAmount: 12.5 },
      { mint: PYUSD, uiAmount: 4 },
    ])
  })

  it('drops empty accounts and NFT-like tokens (0 decimals)', async () => {
    rpc({
      spl: {
        body: ok([
          account(USDC, { amount: '0', decimals: 6 }),
          account(NFT, { amount: '1', decimals: 0 }),
          account(BONK, { amount: '150000', decimals: 5 }),
        ]),
      },
      t22: { body: ok([]) },
    })

    await expect(getHoldings(RPC, OWNER)).resolves.toEqual([{ mint: BONK, uiAmount: 1.5 }])
  })

  it('adds up several accounts of the same mint', async () => {
    rpc({
      spl: {
        body: ok([
          account(USDC, { amount: '1000000', decimals: 6 }),
          account(BONK, { amount: '100000', decimals: 5 }),
          account(USDC, { amount: '2500000', decimals: 6 }),
        ]),
      },
      t22: { body: ok([]) },
    })

    await expect(getHoldings(RPC, OWNER)).resolves.toEqual([
      { mint: USDC, uiAmount: 3.5 },
      { mint: BONK, uiAmount: 1 },
    ])
  })

  it('works the amount out from the raw amount and decimals, not the rounded uiAmount fields', async () => {
    rpc({
      spl: {
        body: ok([
          account(USDC, { amount: '1234567', decimals: 6, uiAmount: 1.23, uiAmountString: '1.23' }),
          account(BONK, { amount: '250000', decimals: 5, uiAmount: null, uiAmountString: '' }),
        ]),
      },
      t22: { body: ok([]) },
    })

    await expect(getHoldings(RPC, OWNER)).resolves.toEqual([
      { mint: USDC, uiAmount: 1.234567 },
      { mint: BONK, uiAmount: 2.5 },
    ])
  })

  it('skips accounts it cannot read rather than guessing', async () => {
    const good = account(WIF, { amount: '300', decimals: 2 })
    const unparsed = { account: { data: ['AAAA', 'base64'] }, pubkey: 'x' }
    const notAddress = account('not-a-mint', { amount: '1000', decimals: 3 })
    const badAmount = account(USDC, { amount: '1e6', decimals: 6 })
    const negative = account(USDC, { amount: '-5', decimals: 6 })
    const badDecimals = account(BONK, { amount: '1000', decimals: 2.5 })
    const noDecimals = { ...account(BONK, { amount: '1000', decimals: 3 }) }
    noDecimals.account.data.parsed.info.tokenAmount = { amount: '1000' } as unknown as TokenAmount
    rpc({
      spl: {
        body: ok([null, 'junk', 42, {}, unparsed, notAddress, badAmount, negative, badDecimals, noDecimals, good]),
      },
      t22: { body: ok([]) },
    })

    await expect(getHoldings(RPC, OWNER)).resolves.toEqual([{ mint: WIF, uiAmount: 3 }])
  })
})

describe('getHoldings: failures', () => {
  const both = (reply: Reply | (() => never)) => rpc({ spl: reply, t22: { body: ok([]) } })

  it.each<[string, Reply, HoldingsErrorKind]>([
    ['HTTP 429', { body: 'Too many requests', status: 429 }, 'rate_limited'],
    [
      'a JSON-RPC 429 error',
      { body: { error: { code: 429, message: 'Too many requests for a specific RPC call' }, id: 1, jsonrpc: '2.0' } },
      'rate_limited',
    ],
    [
      'a rate-limit message under another code',
      { body: { error: { code: -32005, message: 'Rate limit exceeded' }, id: 1, jsonrpc: '2.0' } },
      'rate_limited',
    ],
    [
      'an invalid-params error',
      { body: { error: { code: -32602, message: 'Invalid param: WrongSize' }, id: 1, jsonrpc: '2.0' } },
      'invalid',
    ],
    [
      'any other JSON-RPC error',
      { body: { error: { code: -32603, message: 'Internal error' }, id: 1, jsonrpc: '2.0' } },
      'failed',
    ],
    ['HTTP 500', { body: { error: 'boom' }, status: 500 }, 'failed'],
    ['HTTP 403', { body: 'forbidden', status: 403 }, 'failed'],
    ['a body that is not JSON', { body: '<html>oops</html>' }, 'failed'],
    ['no result', { body: { id: 1, jsonrpc: '2.0' } }, 'failed'],
    ['a value that is not a list', { body: ok({ accounts: [] }) }, 'failed'],
    ['a null result', { body: { id: 1, jsonrpc: '2.0', result: null } }, 'failed'],
  ])('%s -> %s', async (_label, reply, kind) => {
    both(reply)
    expect((await failure(getHoldings(RPC, OWNER))).kind).toBe(kind)
  })

  it('fails when either program’s request fails', async () => {
    rpc({ spl: { body: ok([]) }, t22: { body: 'busy', status: 429 } })
    expect((await failure(getHoldings(RPC, OWNER))).kind).toBe('rate_limited')
  })

  it('reports no answer at all as offline', async () => {
    both(() => {
      throw new TypeError('Network request failed')
    })
    const error = await failure(getHoldings(RPC, OWNER))
    expect(error.kind).toBe('offline')
    expect(error.cause).toBeInstanceOf(TypeError)
  })

  it('passes a caller’s cancel through untouched, so react-query treats it as a cancel', async () => {
    const controller = new AbortController()
    const abort = new DOMException('aborted', 'AbortError')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        controller.abort(abort)
        throw abort
      }),
    )

    await expect(getHoldings(RPC, OWNER, controller.signal)).rejects.toBe(abort)
  })
})
