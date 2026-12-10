import { MAJOR_POOL_MIN_RESERVE_USD } from '@xray/shared';
import { num } from './num';

export interface Env {
  CG_API_KEY?: string;
  CG_BASE_URL?: string;
  /** Header that carries the key. Defaults to the Pro header; a free Demo key uses 'x-cg-demo-api-key'. */
  CG_KEY_HEADER?: string;
  /** The app's signing-cert SHA-256 fingerprints, comma-separated, for /.well-known/assetlinks.json. Not a secret. */
  ANDROID_CERT_SHA256?: string;
  RL?: RateLimit;
}

export class UpstreamError extends Error {
  constructor(
    readonly status: number,
    message = `upstream responded ${status}`,
  ) {
    super(message);
    this.name = 'UpstreamError';
  }
}

/** Anything that is not already an UpstreamError (timeout, network) is reported as a gateway failure. */
export function toUpstream(e: unknown): UpstreamError {
  if (e instanceof UpstreamError) return e;
  const timeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
  return new UpstreamError(timeout ? 504 : 502, timeout ? 'upstream timed out' : 'upstream unreachable');
}

const PRO_BASE = 'https://pro-api.coingecko.com/api/v3';
const KEYLESS_BASE = 'https://api.geckoterminal.com/api/v2';
const TIMEOUT_MS = 6000;
/** Error code CoinGecko uses for an expired key or an endpoint outside the plan. */
const CG_KEY_REJECTED = 10005;

/** Shared by the calls of one report so a rejected key is only discovered once. */
export type CgSession = { source: 'pro' | 'keyless' };

export function newSession(env: Env): CgSession {
  return { source: env.CG_API_KEY ? 'pro' : 'keyless' };
}

async function errorCode(res: Response): Promise<number | null> {
  try {
    const body = (await res.json()) as { status?: { error_code?: unknown }; error?: { status?: unknown } };
    const code = Number(body?.status?.error_code ?? body?.error?.status);
    return Number.isFinite(code) ? code : null;
  } catch {
    return null;
  }
}

function request(env: Env, source: 'pro' | 'keyless', path: string, timeoutMs: number): Promise<Response> {
  const signal = AbortSignal.timeout(timeoutMs);
  if (source === 'pro') {
    return fetch((env.CG_BASE_URL ?? PRO_BASE) + path, {
      headers: { accept: 'application/json', [env.CG_KEY_HEADER ?? 'x-cg-pro-api-key']: env.CG_API_KEY ?? '' },
      signal,
    });
  }
  return fetch(KEYLESS_BASE + path.replace(/^\/onchain/, ''), {
    headers: { accept: 'application/json' },
    signal,
  });
}

/**
 * GET a CoinGecko onchain path (starting with `/onchain/`). Uses Pro when a key is configured,
 * else keyless GeckoTerminal. A rejected key falls back to keyless once and stays there for `session`.
 */
export async function cgGet(
  env: Env,
  onchainPath: string,
  init: { timeoutMs?: number; session?: CgSession } = {},
): Promise<unknown> {
  const session = init.session ?? newSession(env);
  const timeoutMs = init.timeoutMs ?? TIMEOUT_MS;
  const source = session.source; // parallel calls may flip the session while this one is in flight
  let res = await request(env, source, onchainPath, timeoutMs);
  if (!res.ok && source === 'pro') {
    const rejected = res.status === 401 || (await errorCode(res.clone())) === CG_KEY_REJECTED;
    if (rejected) {
      session.source = 'keyless';
      res = await request(env, 'keyless', onchainPath, timeoutMs);
    }
  }
  if (!res.ok) throw new UpstreamError(res.status);
  return res.json();
}

/** GeckoTerminal's simple price call takes up to 30 addresses. */
const PRICE_CHUNK = 30;

export const priceQuery = '?include_24hr_price_change=true&include_total_reserve_in_usd=true';

export function pricePath(addresses: string[]): string {
  return `/onchain/simple/networks/solana/token_price/${addresses.join(',')}${priceQuery}`;
}

export type PriceAttrs = {
  token_prices?: Record<string, unknown>;
  h24_price_change_percentage?: Record<string, unknown>;
  total_reserve_in_usd?: Record<string, unknown>;
};

/** Raw simple-price attributes, chunked to the per-call limit and merged. */
export async function cgPriceAttrs(env: Env, addresses: string[], session = newSession(env)): Promise<PriceAttrs> {
  const merged: Required<PriceAttrs> = { token_prices: {}, h24_price_change_percentage: {}, total_reserve_in_usd: {} };
  for (let i = 0; i < addresses.length; i += PRICE_CHUNK) {
    const body = (await cgGet(env, pricePath(addresses.slice(i, i + PRICE_CHUNK)), { session })) as {
      data?: { attributes?: PriceAttrs };
    };
    const attrs = body?.data?.attributes;
    Object.assign(merged.token_prices, attrs?.token_prices);
    Object.assign(merged.h24_price_change_percentage, attrs?.h24_price_change_percentage);
    Object.assign(merged.total_reserve_in_usd, attrs?.total_reserve_in_usd);
  }
  return merged;
}

/**
 * Price per address for My wallet, which values and ranks holdings by amount × price. A token whose pools CoinGecko
 * totals at less than MAJOR_POOL_MIN_RESERVE_USD gets no price, and that includes totals under $1, which R61's
 * computedReserve elsewhere treats as "not computed yet" (R109). Airdropped dust and a total not computed yet both
 * mean nobody could sell at the quoted price, so the wallet must not value or rank a holding by it, nor give it an
 * automatic check. Only a missing or unparseable total leaves the price as it is.
 */
export async function fetchPrices(env: Env, addresses: string[]): Promise<Record<string, number | null>> {
  let attrs: PriceAttrs;
  try {
    attrs = await cgPriceAttrs(env, addresses);
  } catch (e) {
    throw toUpstream(e);
  }
  const priceOf = (a: string): number | null => {
    const reserve = num(attrs.total_reserve_in_usd?.[a]);
    return reserve !== null && reserve < MAJOR_POOL_MIN_RESERVE_USD ? null : num(attrs.token_prices?.[a]);
  };
  return Object.fromEntries(addresses.map((a) => [a, priceOf(a)]));
}
