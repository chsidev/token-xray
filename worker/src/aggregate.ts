import { MAJOR_POOL_MIN_RESERVE_USD, evaluate, isSolanaAddress } from '@xray/shared';
import type { Snapshot, TxWindow, XrayReport } from '@xray/shared';
import { cgGet, cgPriceAttrs, newSession, toUpstream, UpstreamError, type CgSession, type Env, type PriceAttrs } from './cg';
import { num } from './num';

export { num } from './num';

const NET = '/onchain/networks/solana';
const SNAPSHOT_CONCURRENCY = 3;

type Json = Record<string, unknown>;
type Raw = { data?: unknown; included?: unknown };

const obj = (x: unknown): Json => (x && typeof x === 'object' ? (x as Json) : {});
const str = (x: unknown): string | null => (typeof x === 'string' && x !== '' ? x : null);

// ---- pure mapping: raw JSON -> report sections ----

export function mapInfo(raw: unknown) {
  const a = obj(obj(obj(raw).data).attributes);
  const holders = obj(a.holders);
  const honeypot = a.is_honeypot;
  return {
    name: str(a.name),
    symbol: str(a.symbol),
    imageUrl: str(a.image_url),
    coingeckoCoinId: str(a.coingecko_coin_id),
    security: {
      mintAuthority: str(a.mint_authority),
      freezeAuthority: str(a.freeze_authority),
      isHoneypot:
        honeypot === 'yes' || honeypot === true
          ? true
          : honeypot === 'no' || honeypot === false
            ? false
            : honeypot === 'unknown'
              ? ('unknown' as const)
              : null,
      gtScore: num(a.gt_score),
      gtVerified: typeof a.gt_verified === 'boolean' ? a.gt_verified : null,
      developerHoldingPct: num(a.developer_holding_percentage),
      top10Pct: num(obj(holders.distribution_percentage).top_10),
      holdersCount: num(holders.count),
    },
  };
}

const EMPTY_INFO = mapInfo(null);

function txWindow(x: unknown): TxWindow | null {
  const w = obj(x);
  const buys = num(w.buys);
  const sells = num(w.sells);
  return buys === null || sells === null ? null : { buys, sells };
}

/** Sums buys/sells over the pools that report a window; null when none do. */
function sumWindows(windows: (TxWindow | null)[]): TxWindow | null {
  const seen = windows.filter((w): w is TxWindow => w !== null);
  return seen.length === 0 ? null : { buys: seen.reduce((n, w) => n + w.buys, 0), sells: seen.reduce((n, w) => n + w.sells, 0) };
}

export function mapPools(raw: unknown, mint = ''): {
  poolCount: number;
  totalReserveUsd: number | null;
  oldestPoolCreatedAt: string | null;
  topPool: NonNullable<XrayReport['liquidity']['topPool']> | null;
  tx: XrayReport['liquidity']['tx'];
  susReports: number | null;
} {
  const body = obj(raw) as Raw;
  const pools = Array.isArray(body.data) ? body.data.map(obj) : [];
  const dexNames = new Map<string, string>();
  for (const inc of Array.isArray(body.included) ? body.included.map(obj) : []) {
    const name = str(obj(inc.attributes).name);
    if (inc.type === 'dex' && typeof inc.id === 'string' && name) dexNames.set(inc.id, name);
  }

  let total: number | null = null;
  let top: { pool: Json; reserve: number | null } | null = null;
  let oldest: { at: string; ms: number } | null = null;
  let oldestAny: { at: string; ms: number } | null = null;
  let sus: number | null = null;
  const baseId = `solana_${mint}`;
  const baseWindows: { h1: (TxWindow | null)[]; h24: (TxWindow | null)[] } = { h1: [], h24: [] };

  for (const pool of pools) {
    const a = obj(pool.attributes);
    const reserve = num(a.reserve_in_usd);
    if (reserve !== null) total = (total ?? 0) + reserve;
    if (obj(obj(obj(pool.relationships).base_token).data).id === baseId) {
      // Dust pools are skipped for trades so wash trading there cannot mask dumping in the real pools.
      if (reserve !== null && reserve >= MAJOR_POOL_MIN_RESERVE_USD) {
        const t = obj(a.transactions);
        baseWindows.h1.push(txWindow(t.h1));
        baseWindows.h24.push(txWindow(t.h24));
      }
      // Highest count on the token's own pools; quote-side pairings are where scam pile-ons happen.
      const reports = num(a.community_sus_report);
      if (reports !== null) sus = Math.max(sus ?? 0, reports);
    }
    if (!top || (reserve ?? -Infinity) > (top.reserve ?? -Infinity)) top = { pool, reserve };

    const created = str(a.pool_created_at);
    const ms = created ? Date.parse(created) : NaN;
    if (created && !Number.isNaN(ms)) {
      if (!oldestAny || ms < oldestAny.ms) oldestAny = { at: created, ms };
      if (reserve !== null && reserve >= MAJOR_POOL_MIN_RESERVE_USD && (!oldest || ms < oldest.ms)) oldest = { at: created, ms };
    }
  }

  let topPool: ReturnType<typeof mapPools>['topPool'] = null;
  if (top) {
    const a = obj(top.pool.attributes);
    const tx = obj(a.transactions);
    const dexId = obj(obj(obj(top.pool.relationships).dex).data).id;
    topPool = {
      address: str(a.address) ?? String(top.pool.id ?? '').replace(/^solana_/, ''),
      dex: typeof dexId === 'string' ? (dexNames.get(dexId) ?? null) : null,
      reserveUsd: top.reserve,
      createdAt: str(a.pool_created_at),
      lockedLiquidityPct: null,
      h1: txWindow(tx.h1),
      h24: txWindow(tx.h24),
    };
  }
  return {
    poolCount: pools.length,
    totalReserveUsd: total,
    // With no major pool, the oldest pool of any size beats "unknown".
    oldestPoolCreatedAt: (oldest ?? oldestAny)?.at ?? null,
    topPool,
    tx: { h1: sumWindows(baseWindows.h1), h24: sumWindows(baseWindows.h24) },
    susReports: sus,
  };
}

export function mapPoolDetail(raw: unknown): number | null {
  return num(obj(obj(obj(raw).data).attributes).locked_liquidity_percentage);
}

export function mapPrice(attrs: PriceAttrs, address: string) {
  return {
    priceUsd: num(attrs.token_prices?.[address]),
    change24hPct: num(attrs.h24_price_change_percentage?.[address]),
    totalReserveUsd: num(attrs.total_reserve_in_usd?.[address]),
  };
}

export function mapToken(raw: unknown) {
  const a = obj(obj(obj(raw).data).attributes);
  return { name: str(a.name), symbol: str(a.symbol), imageUrl: str(a.image_url), coingeckoCoinId: str(a.coingecko_coin_id) };
}

/** The base token mint of a pool response, or null. */
export function mapPoolBaseMint(raw: unknown): string | null {
  const id = obj(obj(obj(obj(raw).data).relationships).base_token).data;
  const tokenId = obj(id).id;
  const mint = typeof tokenId === 'string' ? tokenId.replace(/^solana_/, '') : '';
  return isSolanaAddress(mint) ? mint : null;
}

// ---- fetching ----

const isNotFound = (e: unknown) => e instanceof UpstreamError && e.status === 404;

type Wave = [PromiseSettledResult<unknown>, PromiseSettledResult<unknown>, PromiseSettledResult<PriceAttrs>];

/** First wave, all in parallel: info, pools, price. */
function firstWave(env: Env, session: CgSession, mint: string, prefetched?: PriceAttrs): Promise<Wave> {
  const get = (path: string) => cgGet(env, path, { session });
  return Promise.allSettled([
    get(`${NET}/tokens/${mint}/info`),
    get(`${NET}/tokens/${mint}/pools?include=dex&include_gt_community_data=true`),
    prefetched ? Promise.resolve(prefetched) : cgPriceAttrs(env, [mint], session),
  ]);
}

async function assemble(
  env: Env,
  session: CgSession,
  mint: string,
  now: Date,
  resolvedFrom: XrayReport['resolvedFrom'],
  [info, pools, price]: Wave,
): Promise<XrayReport> {
  const get = (path: string) => cgGet(env, path, { session });
  const partial: string[] = [];
  if (info.status === 'rejected') partial.push('info');
  if (pools.status === 'rejected') partial.push('pools');
  if (price.status === 'rejected') partial.push('price');

  const infoMapped = info.status === 'fulfilled' ? mapInfo(info.value) : EMPTY_INFO;
  const poolsMapped = pools.status === 'fulfilled' ? mapPools(pools.value, mint) : null;
  const priceMapped = price.status === 'fulfilled' ? mapPrice(price.value, mint) : { priceUsd: null, change24hPct: null, totalReserveUsd: null };

  // Second wave: top-pool detail, and token details only when `info` did not supply a name.
  // Upstream-supplied ids only go into a path once they look like an address.
  const topPoolAddress = poolsMapped?.topPool && isSolanaAddress(poolsMapped.topPool.address) ? poolsMapped.topPool.address : null;
  if (poolsMapped?.topPool && !topPoolAddress) partial.push('pool');
  const needsToken = !infoMapped.name || !infoMapped.symbol;
  const [detail, tokenRes] = await Promise.allSettled([
    topPoolAddress ? get(`${NET}/pools/${topPoolAddress}?include_volume_breakdown=true`) : Promise.resolve(null),
    needsToken ? get(`${NET}/tokens/${mint}`) : Promise.resolve(null),
  ]);
  let locked: number | null = null;
  if (detail.status === 'rejected') partial.push('pool');
  else if (detail.value) locked = mapPoolDetail(detail.value);
  if (needsToken && tokenRes.status === 'rejected') partial.push('token');
  const fallback = tokenRes.status === 'fulfilled' && tokenRes.value ? mapToken(tokenRes.value) : null;
  const short = `${mint.slice(0, 4)}…${mint.slice(-4)}`;

  return {
    address: mint,
    resolvedFrom,
    fetchedAt: now.toISOString(),
    partial,
    token: {
      name: infoMapped.name ?? fallback?.name ?? short,
      symbol: infoMapped.symbol ?? fallback?.symbol ?? short,
      imageUrl: infoMapped.imageUrl ?? fallback?.imageUrl ?? null,
      priceUsd: priceMapped.priceUsd,
      change24hPct: priceMapped.change24hPct,
      coingeckoCoinId: infoMapped.coingeckoCoinId ?? fallback?.coingeckoCoinId ?? null,
    },
    security: infoMapped.security,
    liquidity: {
      // CoinGecko's own total is sane; the pool sum is inflated by manipulated pools, so it is only a fallback.
      totalReserveUsd: priceMapped.totalReserveUsd ?? poolsMapped?.totalReserveUsd ?? null,
      oldestPoolCreatedAt: poolsMapped?.oldestPoolCreatedAt ?? null,
      poolCount: poolsMapped?.poolCount ?? 0,
      tx: poolsMapped?.tx ?? { h1: null, h24: null },
      topPool: poolsMapped?.topPool ? { ...poolsMapped.topPool, lockedLiquidityPct: locked } : null,
    },
    community: { susReports: poolsMapped?.susReports ?? null },
  };
}

/**
 * The token counts as existing when info succeeded, the pools call answered 200, or price has a value.
 * Null when the address is neither a token nor a pool. Throws UpstreamError when no section succeeded
 * and the pool route did not resolve, because then we cannot tell whether the token exists.
 */
export async function buildReport(
  env: Env,
  address: string,
  now: Date,
  prefetched?: PriceAttrs,
): Promise<XrayReport | null> {
  const session = newSession(env);
  const wave = await firstWave(env, session, address, prefetched);
  const [info, pools, price] = wave;
  // Price cannot prove a token that has neither info nor pools.
  const noListing = info.status === 'rejected' && isNotFound(info.reason) && pools.status === 'rejected' && isNotFound(pools.reason);
  const priced = price.status === 'fulfilled' && mapPrice(price.value, address).priceUsd !== null;
  if (info.status === 'fulfilled' || pools.status === 'fulfilled' || (priced && !noListing)) {
    return assemble(env, session, address, now, 'token', wave);
  }

  // Nothing answered for this address as a token: it may be a pool.
  let poolFailure: unknown;
  try {
    const pool = await cgGet(env, `${NET}/pools/${address}?include=base_token`, { session });
    const mint = mapPoolBaseMint(pool);
    if (mint) return assemble(env, session, mint, now, 'pool', await firstWave(env, session, mint));
    poolFailure = new UpstreamError(502, 'pool has no base token');
  } catch (e) {
    poolFailure = e;
  }
  if (noListing && isNotFound(poolFailure)) return null;
  const cause = [info, pools, price].find((r) => r.status === 'rejected' && !isNotFound(r.reason));
  throw toUpstream(cause?.status === 'rejected' ? cause.reason : poolFailure);
}

// ---- snapshots ----

export async function buildSnapshots(
  env: Env,
  addresses: string[],
  now: Date,
  getReport: (env: Env, address: string, now: Date, prefetched?: PriceAttrs) => Promise<XrayReport | null> = buildReport,
): Promise<Snapshot[]> {
  if (addresses.length === 0) return [];
  let prices: PriceAttrs;
  try {
    prices = await cgPriceAttrs(env, addresses);
  } catch (e) {
    throw toUpstream(e);
  }

  const results: (Snapshot | null)[] = new Array(addresses.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < addresses.length) {
      const i = next++;
      const address = addresses[i]!;
      try {
        const report = await getReport(env, address, now, {
          token_prices: { [address]: prices.token_prices?.[address] },
          h24_price_change_percentage: { [address]: prices.h24_price_change_percentage?.[address] },
          total_reserve_in_usd: { [address]: prices.total_reserve_in_usd?.[address] },
        });
        if (!report) continue;
        results[i] = {
          address,
          symbol: report.token.symbol,
          priceUsd: num(prices.token_prices?.[address]),
          totalReserveUsd: num(prices.total_reserve_in_usd?.[address]),
          reds: evaluate(report, now).reds,
          at: now.toISOString(),
        };
      } catch {
        // A token we cannot evaluate is left out rather than guessed at.
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(SNAPSHOT_CONCURRENCY, addresses.length) }, worker));
  return results.filter((s): s is Snapshot => s !== null);
}
