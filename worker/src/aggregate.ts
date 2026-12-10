import { MAJOR_POOL_MIN_RESERVE_USD, evaluate, isSolanaAddress } from '@xray/shared';
import type { Snapshot, TxWindow, XrayReport } from '@xray/shared';
import { cgGet, cgPriceAttrs, newSession, toUpstream, UpstreamError, type CgSession, type Env, type PriceAttrs } from './cg';
import { computedReserve, num } from './num';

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
  const buyers = num(w.buyers);
  const sellers = num(w.sellers);
  return buys === null || sells === null || buyers === null || sellers === null ? null : { buys, sells, buyers, sellers };
}

type BaseWindow = { reserve: number | null; w: TxWindow | null };

/**
 * Trades summed over the token's own pools. Sellers and sells count every base pool, so a dump in a small
 * pool still shows; buyers and buys count major pools only (all base pools if none is major), so padding
 * a dust pool with tiny buys cannot hide selling. Null when no base pool reports a window.
 */
function sumWindows(pools: BaseWindow[]): TxWindow | null {
  const seen = pools.filter((p): p is { reserve: number | null; w: TxWindow } => p.w !== null);
  if (seen.length === 0) return null;
  const major = seen.filter((p) => p.reserve !== null && p.reserve >= MAJOR_POOL_MIN_RESERVE_USD);
  const side = major.length > 0 ? major : seen;
  const add = (ps: { w: TxWindow }[], k: keyof TxWindow) => ps.reduce((n, p) => n + p.w[k], 0);
  return { buys: add(side, 'buys'), buyers: add(side, 'buyers'), sells: add(seen, 'sells'), sellers: add(seen, 'sellers') };
}

/**
 * How far over CoinGecko's own total a pool may read and still be the main pool (R65). The pools endpoint and the
 * price total are not computed at the same moment, so a token's only pool often reads a little over the total;
 * inflated or faked pools are off by about 8x or more.
 */
const TOP_POOL_DRIFT = 1.5;

/**
 * The main pool: the biggest pool of this token (as base) that is no larger than CoinGecko's own total. Pools above
 * that total are inflated or faked, so one over it never beats one within it (R105). Only when no base pool fits
 * does the cap widen to TOP_POOL_DRIFT, base pools first, then any pool. With no total known, any base pool, then
 * any pool.
 */
function pickTop(pools: { pool: Json; reserve: number | null; isBase: boolean }[], total: number | null) {
  const best = (xs: typeof pools) => xs.reduce<(typeof pools)[number] | null>((b, p) => (!b || (p.reserve ?? -Infinity) > (b.reserve ?? -Infinity) ? p : b), null);
  const under = (cap: number | null) => (p: (typeof pools)[number]) => cap === null || (p.reserve !== null && p.reserve <= cap);
  const drifted = under(total === null ? null : total * TOP_POOL_DRIFT);
  return best(pools.filter((p) => p.isBase && under(total)(p))) ?? best(pools.filter((p) => p.isBase && drifted(p))) ?? best(pools.filter(drifted));
}

export function mapPools(raw: unknown, mint: string, reserveCap: number | null = null): {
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
  const entries: { pool: Json; reserve: number | null; isBase: boolean }[] = [];
  let oldest: { at: string; ms: number } | null = null;
  let oldestAny: { at: string; ms: number } | null = null;
  let sus: number | null = null;
  const baseId = `solana_${mint}`;
  const baseWindows: { h1: BaseWindow[]; h24: BaseWindow[] } = { h1: [], h24: [] };

  for (const pool of pools) {
    const a = obj(pool.attributes);
    const reserve = num(a.reserve_in_usd);
    if (reserve !== null) total = (total ?? 0) + reserve;
    const isBase = obj(obj(obj(pool.relationships).base_token).data).id === baseId;
    entries.push({ pool, reserve, isBase });
    if (isBase) {
      const t = obj(a.transactions);
      baseWindows.h1.push({ reserve, w: txWindow(t.h1) });
      baseWindows.h24.push({ reserve, w: txWindow(t.h24) });
      // Highest count on the token's own pools; quote-side pairings are where scam pile-ons happen.
      const reports = num(a.community_sus_report);
      if (reports !== null) sus = sus === null ? reports : Math.max(sus, reports);
    }

    const created = str(a.pool_created_at);
    const ms = created ? Date.parse(created) : NaN;
    if (created && !Number.isNaN(ms)) {
      if (!oldestAny || ms < oldestAny.ms) oldestAny = { at: created, ms };
      if (reserve !== null && reserve >= MAJOR_POOL_MIN_RESERVE_USD && (!oldest || ms < oldest.ms)) oldest = { at: created, ms };
    }
  }

  const top = pickTop(entries, reserveCap);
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
    totalReserveUsd: computedReserve(attrs.total_reserve_in_usd?.[address]),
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

export type ReportOptions = {
  /**
   * For /v1/snapshots, which keep only the red-flag count: skips the top-pool detail call. That call only feeds the
   * lock check, which is never red, so the count is the same; the lock reads unknown, and the report is not marked
   * partial, so it still caches. Saves one upstream call per token on a shared, rate-limited key.
   */
  snapshot?: boolean;
};

async function assemble(
  env: Env,
  session: CgSession,
  mint: string,
  now: Date,
  resolvedFrom: XrayReport['resolvedFrom'],
  [info, pools, price]: Wave,
  { snapshot = false }: ReportOptions,
): Promise<XrayReport> {
  const get = (path: string) => cgGet(env, path, { session });
  const partial: string[] = [];
  if (info.status === 'rejected') partial.push('info');
  if (pools.status === 'rejected') partial.push('pools');
  if (price.status === 'rejected') partial.push('price');

  const infoMapped = info.status === 'fulfilled' ? mapInfo(info.value) : EMPTY_INFO;
  const priceMapped = price.status === 'fulfilled' ? mapPrice(price.value, mint) : { priceUsd: null, change24hPct: null, totalReserveUsd: null };
  const poolsMapped = pools.status === 'fulfilled' ? mapPools(pools.value, mint, priceMapped.totalReserveUsd) : null;

  // Second wave: top-pool detail (not for snapshots), and token details only when `info` did not supply a name.
  // Upstream-supplied ids only go into a path once they look like an address.
  const topPoolAddress = poolsMapped?.topPool && isSolanaAddress(poolsMapped.topPool.address) ? poolsMapped.topPool.address : null;
  if (poolsMapped?.topPool && !topPoolAddress && !snapshot) partial.push('pool');
  const detailAddress = snapshot ? null : topPoolAddress;
  const needsToken = !infoMapped.name || !infoMapped.symbol;
  const [detail, tokenRes] = await Promise.allSettled([
    detailAddress ? get(`${NET}/pools/${detailAddress}?include_volume_breakdown=true`) : Promise.resolve(null),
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
  options: ReportOptions = {},
): Promise<XrayReport | null> {
  const session = newSession(env);
  const wave = await firstWave(env, session, address, prefetched);
  const [info, pools, price] = wave;
  // Price cannot prove a token that has neither info nor pools.
  const noListing = info.status === 'rejected' && isNotFound(info.reason) && pools.status === 'rejected' && isNotFound(pools.reason);
  const priced = price.status === 'fulfilled' && mapPrice(price.value, address).priceUsd !== null;
  if (info.status === 'fulfilled' || pools.status === 'fulfilled' || (priced && !noListing)) {
    return assemble(env, session, address, now, 'token', wave, options);
  }

  // Nothing answered for this address as a token: it may be a pool.
  let poolFailure: unknown;
  try {
    const pool = await cgGet(env, `${NET}/pools/${address}?include=base_token`, { session });
    const mint = mapPoolBaseMint(pool);
    if (mint) return assemble(env, session, mint, now, 'pool', await firstWave(env, session, mint), options);
    poolFailure = new UpstreamError(502, 'pool has no base token');
  } catch (e) {
    poolFailure = e;
  }
  if (noListing && isNotFound(poolFailure)) return null;
  const cause = [info, pools, price].find((r) => r.status === 'rejected' && !isNotFound(r.reason));
  throw toUpstream(cause?.status === 'rejected' ? cause.reason : poolFailure);
}

// ---- snapshots ----

/**
 * Sections whose failure leaves checks that can be red unknown: `info` (mint, freeze, honeypot, holders, creator,
 * trust) and `pools` (age, selling, community). A snapshot built without them would undercount red flags.
 */
const RED_FLAG_SECTIONS = ['info', 'pools'];

/**
 * One snapshot per token that could be fully counted, in request order. A token whose report is missing, failed,
 * or lacks a red-flag section is left out, so the app keeps its previous baseline (R17) and never counts it as clean.
 */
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
        if (!report || report.partial.some((section) => RED_FLAG_SECTIONS.includes(section))) continue;
        results[i] = {
          address,
          symbol: report.token.symbol,
          priceUsd: num(prices.token_prices?.[address]),
          totalReserveUsd: computedReserve(prices.total_reserve_in_usd?.[address]) ?? report.liquidity.totalReserveUsd,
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
