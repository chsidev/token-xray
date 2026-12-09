import { isSolanaAddress } from '@xray/shared'

/** The SPL Token program. */
export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
/** The Token-2022 program (token extensions). */
export const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'

/** Same budget as the Worker calls: long enough for a slow public RPC, short enough that a dead network gives up. */
export const RPC_TIMEOUT_MS = 15_000

/** One fungible token in a wallet: its mint and how much of it the wallet holds, in whole tokens. */
export type Holding = { mint: string; uiAmount: number }

/**
 * Why the wallet couldn't be read, in the terms the screen needs:
 *  - rate_limited: the RPC asked us to slow down (HTTP 429, or a JSON-RPC rate-limit error)
 *  - invalid:      the RPC refused the address (JSON-RPC invalid params)
 *  - offline:      no answer at all: no network, an unreachable RPC, or no reply within the timeout
 *  - failed:       any other error, or an answer we couldn't read
 */
export type HoldingsErrorKind = 'rate_limited' | 'invalid' | 'offline' | 'failed'

export class HoldingsError extends Error {
  readonly kind: HoldingsErrorKind

  constructor(kind: HoldingsErrorKind, init: { cause?: unknown; detail?: string } = {}) {
    super(init.detail ? `${kind}: ${init.detail}` : kind, { cause: init.cause })
    this.name = 'HoldingsError'
    this.kind = kind
  }
}

// JSON-RPC 2.0's code for bad params: the RPC's answer to an address that doesn't decode to 32 bytes.
const INVALID_PARAMS = -32602
const RATE_LIMIT_MESSAGE = /too many requests|rate limit/i

type JsonObject = Record<string, unknown>

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * The fungible tokens `owner` holds on mainnet, read straight from the Solana RPC (no Worker involved).
 *
 * Asks `getTokenAccountsByOwner` (jsonParsed) for SPL Token and Token-2022 accounts, keeps accounts with a
 * balance and at least one decimal (0-decimal tokens are NFT-like), and adds up accounts of the same mint.
 * The answer is untrusted: an account that doesn't read cleanly is skipped, and an answer without a list of
 * accounts is a failure. Listed in the order the RPC returns them, SPL Token first.
 *
 * Every failure is a HoldingsError, except a cancel by the caller's `signal`, which is rethrown as-is.
 */
export async function getHoldings(rpcUrl: string, owner: string, signal?: AbortSignal): Promise<Holding[]> {
  const lists = await Promise.all(
    [TOKEN_PROGRAM, TOKEN_2022_PROGRAM].map((programId) => tokenAccounts(rpcUrl, owner, programId, signal)),
  )

  const totals = new Map<string, number>()
  for (const item of lists.flat()) {
    const holding = readHolding(item)
    if (holding) {
      totals.set(holding.mint, (totals.get(holding.mint) ?? 0) + holding.uiAmount)
    }
  }
  return [...totals].map(([mint, uiAmount]) => ({ mint, uiAmount }))
}

/** One program's token accounts for `owner`, as the raw (unchecked) items of `result.value`. */
async function tokenAccounts(rpcUrl: string, owner: string, programId: string, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(RPC_TIMEOUT_MS)
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
  const body = JSON.stringify({
    id: 1,
    jsonrpc: '2.0',
    method: 'getTokenAccountsByOwner',
    params: [owner, { programId }, { commitment: 'confirmed', encoding: 'jsonParsed' }],
  })

  let response: Response
  try {
    response = await fetch(rpcUrl, {
      body,
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      method: 'POST',
      signal: combined,
    })
  } catch (cause) {
    if (signal?.aborted) {
      throw cause
    }
    throw new HoldingsError('offline', { cause })
  }

  if (response.status === 429) {
    throw new HoldingsError('rate_limited', { detail: 'HTTP 429' })
  }
  if (!response.ok) {
    throw new HoldingsError('failed', { detail: `HTTP ${response.status}` })
  }

  let json: unknown
  try {
    json = await response.json()
  } catch (cause) {
    if (signal?.aborted) {
      throw cause
    }
    // The body stopped arriving (timeout) or wasn't JSON.
    throw new HoldingsError(timeout.aborted ? 'offline' : 'failed', { cause })
  }

  if (isObject(json) && isObject(json.error)) {
    throw rpcError(json.error)
  }
  if (!isObject(json) || !isObject(json.result) || !Array.isArray(json.result.value)) {
    throw new HoldingsError('failed', { detail: 'unexpected answer' })
  }
  return json.result.value as unknown[]
}

function rpcError(error: JsonObject): HoldingsError {
  const message = typeof error.message === 'string' ? error.message : ''
  const detail = `RPC ${String(error.code)} ${message}`.trim()
  if (error.code === 429 || RATE_LIMIT_MESSAGE.test(message)) {
    return new HoldingsError('rate_limited', { detail })
  }
  if (error.code === INVALID_PARAMS) {
    return new HoldingsError('invalid', { detail })
  }
  return new HoldingsError('failed', { detail })
}

/**
 * A holding from one jsonParsed token account, or null when it is empty, NFT-like, or doesn't read cleanly.
 * The amount comes from the raw integer `amount` and `decimals`, not the rounded `uiAmount` fields.
 */
function readHolding(item: unknown): Holding | null {
  if (!isObject(item) || !isObject(item.account) || !isObject(item.account.data)) {
    return null
  }
  const parsed = item.account.data.parsed
  if (!isObject(parsed) || !isObject(parsed.info) || !isObject(parsed.info.tokenAmount)) {
    return null
  }
  const { mint, tokenAmount } = parsed.info as { mint: unknown; tokenAmount: JsonObject }
  const { amount, decimals } = tokenAmount
  if (typeof mint !== 'string' || !isSolanaAddress(mint)) {
    return null
  }
  if (typeof amount !== 'string' || !/^\d+$/.test(amount) || /^0+$/.test(amount)) {
    return null
  }
  if (typeof decimals !== 'number' || !Number.isInteger(decimals) || decimals <= 0) {
    return null
  }
  const uiAmount = Number(amount) / 10 ** decimals
  return Number.isFinite(uiAmount) && uiAmount > 0 ? { mint, uiAmount } : null
}
