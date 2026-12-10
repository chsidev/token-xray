import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluate, type Snapshot, type XrayReport } from '@xray/shared';
import { buildReport, buildSnapshots, num } from '../src/aggregate';
import { fetchPrices, UpstreamError, type Env } from '../src/cg';
import { handle, type Deps } from '../src/http';

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const POOL = '5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9';
const NOW = new Date('2026-12-09T12:00:00Z');

const fx = (name: string): unknown =>
  JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', `${name}.json`), 'utf8'));
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const notFound = () => json({ status: { error_code: 404, error_message: 'not found' } }, 404);

type Route = 'info' | 'pools' | 'pool' | 'resolve' | 'token' | 'price';
type Call = { url: URL; headers: Headers };
type Overrides = Partial<Record<Route, (id: string, url: URL) => Response>>;

/** Serves the recorded fixtures; `overrides` replace a route. Records every call. */
function stubFetch(overrides: Overrides = {}) {
  const calls: Call[] = [];
  const defaults: Record<Route, (id: string, url: URL) => Response> = {
    info: (id) => (id === BONK ? json(fx('bonk-info')) : id === USDC ? json(fx('usdc-info')) : notFound()),
    pools: (id) => (id === BONK ? json(fx('bonk-pools')) : id === USDC ? json(fx('usdc-pools')) : notFound()),
    pool: () => json(fx('bonk-pool')),
    resolve: (id) => (id === POOL ? json(fx('bonk-pool-resolve')) : notFound()),
    token: (id) => (id === BONK ? json(fx('bonk-token')) : id === USDC ? json(fx('usdc-token')) : notFound()),
    price: () => json(fx('simple-price')),
  };
  const handler = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    calls.push({ url, headers: new Headers(init?.headers) });
    const path = url.pathname.replace(/^\/api\/v[23]\/onchain/, '').replace(/^\/api\/v2/, '');
    let route: Route;
    let id = '';
    let m: RegExpMatchArray | null;
    if (path.startsWith('/simple/networks/solana/token_price/')) route = 'price';
    else if ((m = path.match(/^\/networks\/solana\/pools\/([^/]+)$/))) {
      id = m[1]!;
      route = url.searchParams.get('include') === 'base_token' ? 'resolve' : 'pool';
    } else if ((m = path.match(/^\/networks\/solana\/tokens\/([^/]+)\/(info|pools)$/))) {
      id = m[1]!;
      route = m[2] as Route;
    } else if ((m = path.match(/^\/networks\/solana\/tokens\/([^/]+)$/))) {
      id = m[1]!;
      route = 'token';
    } else throw new Error(`unrouted ${url.href}`);
    return (overrides[route] ?? defaults[route])(id, url);
  };
  vi.stubGlobal('fetch', vi.fn(handler));
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('num', () => {
  it('accepts finite numbers and numeric strings only', () => {
    expect(num('71.234')).toBe(71.234);
    expect(num(5)).toBe(5);
    expect(num(0)).toBe(0);
    expect(num('0.0')).toBe(0);
    expect(num(NaN)).toBeNull();
    expect(num(Infinity)).toBeNull();
    expect(num('')).toBeNull();
    expect(num('  ')).toBeNull();
    expect(num('abc')).toBeNull();
    expect(num(null)).toBeNull();
    expect(num(undefined)).toBeNull();
    expect(num({})).toBeNull();
  });
});

describe('buildReport', () => {
  it('builds a full report for a token address', async () => {
    stubFetch();
    const r = await buildReport({}, BONK, NOW);
    expect(r).not.toBeNull();
    expect(r!.resolvedFrom).toBe('token');
    expect(r!.address).toBe(BONK);
    expect(r!.fetchedAt).toBe(NOW.toISOString());
    expect(r!.partial).toEqual([]);
    expect(r!.token).toMatchObject({ name: 'Bonk', symbol: 'Bonk', coingeckoCoinId: 'bonk' });
    expect(r!.token.priceUsd).toBeGreaterThan(0);
    expect(r!.token.change24hPct).toBeCloseTo(-2.78, 1);
    expect(r!.security).toMatchObject({
      mintAuthority: 'no',
      freezeAuthority: 'no',
      isHoneypot: 'unknown',
      gtVerified: true,
      developerHoldingPct: 0,
      top10Pct: 40.9651,
      holdersCount: 1015320,
    });
    expect(r!.security.gtScore).toBeCloseTo(56.65, 1);
    // CoinGecko's own total from the simple-price call, not the pool sum (399,667).
    expect(r!.liquidity.totalReserveUsd).toBeCloseTo(1308660.8749, 3);
    expect(r!.liquidity.poolCount).toBe(3);
    expect(r!.liquidity.oldestPoolCreatedAt).toMatch(/^20\d\d-/);
    expect(r!.liquidity.topPool).toMatchObject({ address: '31p1hptjhFo6ZD8oBqkfutNXQKGGPyi7YcEAfsyKW777', dex: 'Meteora', reserveUsd: 184672.9847, lockedLiquidityPct: 0 });
    expect(r!.liquidity.topPool!.h1).toEqual({ buys: 7, sells: 24, buyers: 4, sellers: 5 });
    expect(r!.liquidity.topPool!.h24).toEqual({ buys: 529, sells: 658, buyers: 228, sellers: 244 });
    expect(r!.liquidity.tx).toEqual({
      h1: { buys: 215, sells: 81, buyers: 92, sellers: 31 },
      h24: { buys: 4892, sells: 4828, buyers: 1236, sellers: 1307 },
    });
    expect(r!.community.susReports).toBe(0);
  });

  it('keeps the raw authority strings and a null community count when absent', async () => {
    stubFetch();
    const r = await buildReport({}, USDC, NOW);
    expect(r!.security.mintAuthority).toBe('yes');
    expect(r!.security.freezeAuthority).toBe('yes');
    expect(r!.security.developerHoldingPct).toBeNull();
    expect(r!.community.susReports).toBeNull();
  });

  it('takes the top pool by reserve and the oldest age from major pools only', async () => {
    const pool = (addr: string, reserve: string | null, created: string) => ({
      id: `solana_${addr}`,
      type: 'pool',
      attributes: {
        address: addr,
        reserve_in_usd: reserve,
        pool_created_at: created,
        transactions: { h1: { buys: 1, sells: 2 }, h24: { buys: 3, sells: 4 } },
      },
      relationships: { dex: { data: { id: 'orca', type: 'dex' } } },
    });
    stubFetch({
      pools: () =>
        json({
          data: [
            pool('small', '50000', '2026-06-01T00:00:00Z'),
            pool('dust', '10', '2020-01-01T00:00:00Z'),
            pool('big', '900000', '2026-03-01T00:00:00Z'),
            pool('none', null, '2019-01-01T00:00:00Z'),
          ],
          included: [{ id: 'orca', type: 'dex', attributes: { name: 'Orca' } }],
        }),
      pool: () => json({ data: { attributes: {} } }),
      price: () => json({ data: { attributes: { token_prices: { [BONK]: '1' } } } }),
    });
    const r = await buildReport({}, BONK, NOW);
    expect(r!.liquidity.topPool!.address).toBe('big');
    expect(r!.liquidity.totalReserveUsd).toBe(950010);
    expect(r!.liquidity.oldestPoolCreatedAt).toBe('2026-03-01T00:00:00Z');
    expect(r!.liquidity.poolCount).toBe(4);
    expect(r!.liquidity.topPool!.lockedLiquidityPct).toBeNull();
  });

  it('resolves a pool address to its base token mint', async () => {
    const calls = stubFetch();
    const r = await buildReport({}, POOL, NOW);
    expect(r!.resolvedFrom).toBe('pool');
    expect(r!.address).toBe(BONK);
    expect(r!.liquidity.poolCount).toBe(3);
    expect(calls.length).toBeLessThanOrEqual(8);
  });

  it('returns null when the address is neither a token nor a pool', async () => {
    stubFetch();
    expect(await buildReport({}, 'So11111111111111111111111111111111111111112', NOW)).toBeNull();
  });

  it('throws UpstreamError when info fails and the pool fallback fails too', async () => {
    stubFetch({ info: () => json({}, 500) });
    await expect(buildReport({}, 'Nope1111111111111111111111111111111111111111', NOW)).rejects.toBeInstanceOf(
      UpstreamError,
    );
  });

  it('returns a partial report when info returns 500 but pools answer', async () => {
    stubFetch({ info: () => json({}, 500) });
    const r = await buildReport({}, BONK, NOW);
    expect(r!.resolvedFrom).toBe('token');
    expect(r!.partial).toContain('info');
    expect(r!.security.mintAuthority).toBeNull();
    expect(r!.liquidity.poolCount).toBe(3);
    expect(r!.token.name).toBe('Bonk');
  });

  it('returns a partial report when info times out but pools answer', async () => {
    stubFetch({
      info: () => {
        throw new DOMException('timed out', 'TimeoutError');
      },
    });
    const r = await buildReport({}, BONK, NOW);
    expect(r!.partial).toContain('info');
    expect(r!.security.mintAuthority).toBeNull();
    expect(r!.liquidity.totalReserveUsd).toBeGreaterThan(0);
  });

  it('uses a shortened address and marks token partial when no name source answers', async () => {
    stubFetch({ info: () => json({}, 500), token: () => json({}, 500) });
    const r = await buildReport({}, USDC, NOW);
    expect(r!.partial).toEqual(expect.arrayContaining(['info', 'token']));
    expect(r!.token.name).toBe('EPjF…Dt1v');
    expect(r!.token.imageUrl).toBeNull();
  });

  it('throws UpstreamError when nothing answers and the pool route fails', async () => {
    stubFetch({
      info: () => json({}, 500),
      pools: () => json({}, 500),
      price: () => json({}, 500),
      resolve: () => json({}, 500),
    });
    await expect(buildReport({}, BONK, NOW)).rejects.toBeInstanceOf(UpstreamError);
  });

  it('falls back to a pool when info fails non-404 and the address is a pool', async () => {
    stubFetch({ info: (id) => (id === POOL ? json({}, 500) : json(fx('bonk-info'))) });
    const r = await buildReport({}, POOL, NOW);
    expect(r!.resolvedFrom).toBe('pool');
    expect(r!.address).toBe(BONK);
  });

  it('marks pools as partial, nulls pool fields and keeps the price total when the pools call fails', async () => {
    stubFetch({ pools: () => json({}, 500) });
    const r = await buildReport({}, BONK, NOW);
    expect(r!.partial).toEqual(['pools']);
    expect(r!.liquidity.totalReserveUsd).toBeCloseTo(1308660.8749, 3);
    expect(r!.liquidity.topPool).toBeNull();
    expect(r!.liquidity.tx).toEqual({ h1: null, h24: null });
    expect(r!.security.mintAuthority).toBe('no');
  });

  it('marks price partial and fills the name from the token call when info lacks it', async () => {
    stubFetch({ info: () => json({ data: { attributes: {} } }), price: () => json({}, 500) });
    const r = await buildReport({}, BONK, NOW);
    expect(r!.partial).toEqual(['price']);
    expect(r!.security.mintAuthority).toBeNull();
    expect(r!.token).toMatchObject({ name: 'Bonk', symbol: 'Bonk', priceUsd: null, change24hPct: null });
  });

  it('marks the pool section partial when the top-pool detail fails', async () => {
    stubFetch({ pool: () => json({}, 500) });
    const r = await buildReport({}, BONK, NOW);
    expect(r!.partial).toEqual(['pool']);
    expect(r!.liquidity.topPool!.lockedLiquidityPct).toBeNull();
    expect(r!.liquidity.topPool!.h1).not.toBeNull();
  });

  it('reports a token with no pools', async () => {
    stubFetch({ pools: () => json({ data: [] }) });
    const r = await buildReport({}, BONK, NOW);
    expect(r!.partial).toEqual([]);
    expect(r!.liquidity).toMatchObject({
      oldestPoolCreatedAt: null,
      poolCount: 0,
      topPool: null,
      tx: { h1: null, h24: null },
    });
  });

  it('uses at most 4 upstream calls for a normal token', async () => {
    const calls = stubFetch();
    await buildReport({}, BONK, NOW);
    expect(calls).toHaveLength(4);
  });
});

describe('R44/R45: calibrated liquidity, tx and community', () => {
  const pool = (addr: string, base: string, extra: Record<string, unknown> = {}) => ({
    id: `solana_${addr}`,
    type: 'pool',
    attributes: { address: addr, reserve_in_usd: '5000', pool_created_at: '2026-06-01T00:00:00Z', ...extra },
    relationships: { base_token: { data: { id: `solana_${base}`, type: 'token' } }, dex: { data: { id: 'orca', type: 'dex' } } },
  });
  const win = (b: number, s: number) => ({ buys: b, sells: s, buyers: b, sellers: s });
  const poolsOf = (...data: unknown[]) => () => json({ data, included: [] });
  const noDetail = { pool: () => json({ data: { attributes: {} } }) };

  it('prefers the simple-price total_reserve_in_usd over the pool sum', async () => {
    stubFetch();
    const r = await buildReport({}, USDC, NOW);
    expect(r!.liquidity.totalReserveUsd).toBeCloseTo(298639915.1158, 3);
    expect(r!.liquidity.totalReserveUsd).toBeLessThan(299_000_000); // the pools sum to about $6.16B
  });
  it('falls back to the pool sum when the price call has no total', async () => {
    stubFetch({
      ...noDetail,
      price: () => json({ data: { attributes: { token_prices: { [BONK]: '1' } } } }),
      pools: poolsOf(pool('a', BONK, { reserve_in_usd: '100' }), pool('b', BONK, { reserve_in_usd: '50' })),
    });
    expect((await buildReport({}, BONK, NOW))!.liquidity.totalReserveUsd).toBe(150);
  });
  it('falls back when the price total does not parse', async () => {
    stubFetch({
      ...noDetail,
      price: () => json({ data: { attributes: { total_reserve_in_usd: { [BONK]: 'nope' } } } }),
      pools: poolsOf(pool('a', BONK, { reserve_in_usd: '100' })),
    });
    expect((await buildReport({}, BONK, NOW))!.liquidity.totalReserveUsd).toBe(100);
  });
  it('susReports counts the base pools, not just the top one', async () => {
    stubFetch({
      ...noDetail,
      pools: poolsOf(
        pool('top', BONK, { reserve_in_usd: '9000', community_sus_report: 4 }),
        pool('scam', BONK, { reserve_in_usd: '2000', community_sus_report: 30 }),
      ),
    });
    expect((await buildReport({}, BONK, NOW))!.community.susReports).toBe(30);
  });
  it('susReports is null when no pool reports a count', async () => {
    stubFetch({ ...noDetail, pools: poolsOf(pool('top', BONK, { reserve_in_usd: '9000' })) });
    expect((await buildReport({}, BONK, NOW))!.community.susReports).toBeNull();
  });
  it('tx sums only pools where this token is the base, skipping pools without windows', async () => {
    stubFetch({
      ...noDetail,
      pools: poolsOf(
        pool('a', BONK, { transactions: { h1: win(10, 4), h24: win(100, 40) } }),
        pool('b', BONK, { transactions: { h1: win(5, 1), h24: win(50, 10) } }),
        pool('quote', USDC, { transactions: { h1: win(999, 999), h24: win(999, 999) } }),
        pool('nowin', BONK, {}),
        pool('half', BONK, { transactions: { h1: win(1, 1) } }),
      ),
    });
    expect((await buildReport({}, BONK, NOW))!.liquidity.tx).toEqual({ h1: win(16, 6), h24: win(150, 50) });
  });
  it('tx windows are null when no base pool reports one', async () => {
    stubFetch({ ...noDetail, pools: poolsOf(pool('quote', USDC, { transactions: { h1: win(9, 9), h24: win(9, 9) } })) });
    expect((await buildReport({}, BONK, NOW))!.liquidity.tx).toEqual({ h1: null, h24: null });
  });
  it('tx is null when the pools call failed, and pools is partial', async () => {
    stubFetch({ pools: () => json({}, 500) });
    const r = await buildReport({}, BONK, NOW);
    expect(r!.partial).toEqual(['pools']);
    expect(r!.liquidity.tx).toEqual({ h1: null, h24: null });
  });
});

describe('R50-R53: pools that matter', () => {
  const pool = (addr: string, base: string, reserve: string, extra: Record<string, unknown> = {}) => ({
    id: `solana_${addr}`,
    type: 'pool',
    attributes: { address: addr, reserve_in_usd: reserve, ...extra },
    relationships: { base_token: { data: { id: `solana_${base}`, type: 'token' } } },
  });
  const win = (b: number, s: number) => ({ buys: b, sells: s, buyers: b, sellers: s });
  const run = (...data: unknown[]) => {
    stubFetch({ pools: () => json({ data }), pool: () => json({ data: { attributes: {} } }) });
    return buildReport({}, BONK, NOW);
  };

  it('R50: the top pool carries its own creation time', async () => {
    const r = await run(
      pool('old', BONK, '2000', { pool_created_at: '2020-01-01T00:00:00Z' }),
      pool('top', BONK, '90000', { pool_created_at: '2026-12-08T00:00:00Z' }),
    );
    expect(r!.liquidity.topPool).toMatchObject({ address: 'top', createdAt: '2026-12-08T00:00:00Z' });
    expect(r!.liquidity.oldestPoolCreatedAt).toBe('2020-01-01T00:00:00Z');
  });
  it('R50: createdAt is null when the top pool has no date', async () => {
    expect((await run(pool('top', BONK, '90000')))!.liquidity.topPool!.createdAt).toBeNull();
  });
  it('R51: susReports is the max over base pools; a quote-side pool is ignored', async () => {
    const r = await run(
      pool('a', BONK, '9000', { community_sus_report: 4 }),
      pool('b', BONK, '5000', { community_sus_report: 7 }),
      pool('c', BONK, '3000', { community_sus_report: 2 }),
      pool('quote', USDC, '99000', { community_sus_report: 99 }),
    );
    expect(r!.community.susReports).toBe(7);
  });
  it('R51: susReports is null when no base pool reports a count', async () => {
    const r = await run(pool('a', BONK, '9000'), pool('quote', USDC, '99000', { community_sus_report: 99 }));
    expect(r!.community.susReports).toBeNull();
  });
  it('R52: tx excludes base pools under the major reserve', async () => {
    const r = await run(
      pool('real', BONK, '5000', { transactions: { h1: win(10, 30), h24: win(100, 300) } }),
      pool('dust', BONK, '200', { transactions: { h1: win(500, 0), h24: win(500, 0) } }),
    );
    // Sellers still count the dust pool; buyers do not.
    expect(r!.liquidity.tx).toEqual({
      h1: { buys: 10, buyers: 10, sells: 30, sellers: 30 },
      h24: { buys: 100, buyers: 100, sells: 300, sellers: 300 },
    });
  });
  it('R55: a dump in a dust pool still shows in sellers', async () => {
    const r = await run(
      pool('real', BONK, '5000', { transactions: { h1: win(10, 5), h24: win(10, 5) } }),
      pool('dust', BONK, '200', { transactions: { h1: win(0, 80), h24: win(0, 80) } }),
    );
    expect(r!.liquidity.tx.h1).toMatchObject({ sellers: 85, sells: 85, buyers: 10 });
  });
  it('R55: with no major base pool, buyers fall back to all base pools', async () => {
    const r = await run(pool('a', BONK, '200', { transactions: { h1: win(3, 4), h24: win(3, 4) } }), pool('b', BONK, '50', { transactions: { h1: win(2, 1), h24: win(2, 1) } }));
    expect(r!.liquidity.tx.h1).toEqual({ buys: 5, buyers: 5, sells: 5, sellers: 5 });
  });
  it('R52: a base pool at exactly the major reserve counts for buyers', async () => {
    const r = await run(
      pool('edge', BONK, '1000', { transactions: { h1: win(7, 1), h24: win(7, 1) } }),
      pool('under', BONK, '999.99', { transactions: { h1: win(50, 1), h24: win(50, 1) } }),
    );
    expect(r!.liquidity.tx.h1).toMatchObject({ buyers: 7, sellers: 2 });
  });
  it('R60: a negative first count is not turned into a clean zero', async () => {
    const r = await run(pool('a', BONK, '9000', { community_sus_report: -5 }), pool('b', BONK, '100', { community_sus_report: 3 }));
    expect(r!.community.susReports).toBe(3);
    expect((await run(pool('a', BONK, '9000', { community_sus_report: -5 })))!.community.susReports).toBe(-5);
    expect((await run(pool('a', BONK, '9000', { community_sus_report: 'abc' })))!.community.susReports).toBeNull();
  });
  it('R53: with no major pool, age falls back to the oldest pool of any size', async () => {
    const r = await run(
      pool('a', BONK, '286', { pool_created_at: '2026-12-09T11:50:00Z' }),
      pool('b', BONK, '10', { pool_created_at: '2026-12-09T11:40:00Z' }),
    );
    expect(r!.liquidity.oldestPoolCreatedAt).toBe('2026-12-09T11:40:00Z');
  });
  it('R57: the top pool is the biggest base pool within the price total, not an inflated scam pool', async () => {
    stubFetch({
      pools: () =>
        json({
          data: [
            pool('scam', BONK, '5000000000', { pool_created_at: '2026-12-09T05:00:00Z' }),
            pool('quote', USDC, '900000', { pool_created_at: '2026-12-09T05:00:00Z' }),
            pool('real', BONK, '40000', { pool_created_at: '2023-01-01T00:00:00Z' }),
          ],
        }),
      pool: () => json({ data: { attributes: {} } }),
    });
    const r = await buildReport({}, BONK, NOW); // price total for BONK is $1.3M
    expect(r!.liquidity.topPool!.address).toBe('real');
  });
  it('R57: with no base pool under the total, the biggest pool under it is used', async () => {
    stubFetch({
      pools: () => json({ data: [pool('scam', BONK, '5000000000'), pool('quote', USDC, '900000'), pool('small', USDC, '70')] }),
      pool: () => json({ data: { attributes: {} } }),
    });
    expect((await buildReport({}, BONK, NOW))!.liquidity.topPool!.address).toBe('quote');
  });
  it('R57: when nothing fits under the total, there is no top pool', async () => {
    stubFetch({ pools: () => json({ data: [pool('scam', BONK, '5000000000')] }), pool: () => json({ data: { attributes: {} } }) });
    expect((await buildReport({}, BONK, NOW))!.liquidity.topPool).toBeNull();
  });
  it('R65: a single-pool token whose pool drifts above the price total keeps its top pool and its lock check', async () => {
    const young = '2026-12-09T06:00:00Z';
    stubFetch({
      price: () => json({ data: { attributes: { token_prices: { [BONK]: '1' }, total_reserve_in_usd: { [BONK]: '10000' } } } }),
      // The pools endpoint is a little fresher than the price total: the only pool reads 4% over it.
      pools: () => json({ data: [pool(POOL, BONK, '10400', { pool_created_at: young })] }),
      pool: () => json({ data: { attributes: { locked_liquidity_percentage: '100' } } }),
    });
    const r = (await buildReport({}, BONK, NOW))!;
    expect(r.partial).toEqual([]);
    expect(r.liquidity.topPool).toMatchObject({ address: POOL, lockedLiquidityPct: 100 });
    expect(evaluate(r, NOW).checks.find((c) => c.id === 'locked')).toMatchObject({ status: 'green', value: '100.0%' });
  });
  it('R65: up to 1.5x the price total fits; an inflated pool past it still does not', async () => {
    const run = (reserve: string) => {
      stubFetch({
        price: () => json({ data: { attributes: { total_reserve_in_usd: { [BONK]: '10000' } } } }),
        pools: () => json({ data: [pool('only', BONK, reserve)] }),
        pool: () => json({ data: { attributes: {} } }),
      });
      return buildReport({}, BONK, NOW);
    };
    expect((await run('15000'))!.liquidity.topPool!.address).toBe('only');
    expect((await run('15001'))!.liquidity.topPool).toBeNull();
    expect((await run('80000'))!.liquidity.topPool).toBeNull();
  });
  it('R105: a pool reading 1.3x the price total never beats a pool within it', async () => {
    stubFetch({
      price: () => json({ data: { attributes: { total_reserve_in_usd: { [BONK]: '10000' } } } }),
      pools: () => json({ data: [pool('spoof', BONK, '13000'), pool(POOL, BONK, '9000')] }),
      pool: () => json({ data: { attributes: { locked_liquidity_percentage: '0' } } }),
    });
    expect((await buildReport({}, BONK, NOW))!.liquidity.topPool!.address).toBe(POOL);
  });
  it('R107: a spoofed base pool at 1.3x the total never beats a quote-side pool within it', async () => {
    stubFetch({
      price: () => json({ data: { attributes: { total_reserve_in_usd: { [BONK]: '10000' } } } }),
      pools: () => json({ data: [pool('spoof', BONK, '13000'), pool(POOL, USDC, '9000')] }),
      pool: () => json({ data: { attributes: { locked_liquidity_percentage: '0' } } }),
    });
    expect((await buildReport({}, BONK, NOW))!.liquidity.topPool!.address).toBe(POOL);
  });
  it('R107: with no base pool, a quote-side pool within the total beats a bigger drifted one', async () => {
    stubFetch({
      price: () => json({ data: { attributes: { total_reserve_in_usd: { [BONK]: '10000' } } } }),
      pools: () => json({ data: [pool('drifted', USDC, '14000'), pool(POOL, USDC, '9000')] }),
      pool: () => json({ data: { attributes: { locked_liquidity_percentage: '0' } } }),
    });
    expect((await buildReport({}, BONK, NOW))!.liquidity.topPool!.address).toBe(POOL);
  });
  it('R105: when only a drifted pool exists, it is the main pool', async () => {
    stubFetch({
      price: () => json({ data: { attributes: { total_reserve_in_usd: { [BONK]: '10000' } } } }),
      pools: () => json({ data: [pool(POOL, BONK, '13000')] }),
      pool: () => json({ data: { attributes: { locked_liquidity_percentage: '80' } } }),
    });
    expect((await buildReport({}, BONK, NOW))!.liquidity.topPool).toMatchObject({ address: POOL, lockedLiquidityPct: 80 });
  });
  it('R57: with no price total, base pools are preferred over a bigger quote pool', async () => {
    stubFetch({
      price: () => json({ data: { attributes: { token_prices: { [BONK]: '1' } } } }),
      pools: () => json({ data: [pool('quote', USDC, '900000'), pool('base', BONK, '40000')] }),
      pool: () => json({ data: { attributes: {} } }),
    });
    expect((await buildReport({}, BONK, NOW))!.liquidity.topPool!.address).toBe('base');
  });
  it('R57: USDC is not graded on a scam pool: no locked check, top pool is not a STELLAR/USDC pool', async () => {
    const recorded = fx('usdc-pools') as { data: Record<string, unknown>[] };
    const real = {
      id: 'solana_realusdc',
      type: 'pool',
      attributes: {
        address: 'realusdc',
        reserve_in_usd: '40000000',
        pool_created_at: '2023-03-01T00:00:00Z',
        transactions: { h1: win(50, 50), h24: win(500, 500) },
      },
      relationships: { base_token: { data: { id: `solana_${USDC}`, type: 'token' } } },
    };
    stubFetch({
      pools: () => json({ ...recorded, data: [...recorded.data, real] }),
      pool: () => json({ data: { attributes: { locked_liquidity_percentage: '0' } } }),
    });
    const r = await buildReport({}, USDC, NOW);
    const scam = recorded.data.map((p) => (p.attributes as { address: string }).address);
    expect(scam).not.toContain(r!.liquidity.topPool!.address);
    expect(r!.liquidity.topPool!.address).toBe('realusdc');
    expect(evaluate(r!, NOW).checks.map((c) => c.id)).not.toContain('locked');
  });
  it('R61: a price total below $1 is not computed yet: pool sum is used and the top pool comes from base pools', async () => {
    stubFetch({
      price: () => json({ data: { attributes: { total_reserve_in_usd: { [BONK]: '0.0000004' } } } }),
      pools: () => json({ data: [pool('quote', USDC, '90000'), pool('base', BONK, '14000')] }),
      pool: () => json({ data: { attributes: {} } }),
    });
    const r = await buildReport({}, BONK, NOW);
    expect(r!.liquidity.totalReserveUsd).toBe(104000);
    expect(r!.liquidity.topPool!.address).toBe('base');
  });
  it('R61: a price total of 1.5 is used as given', async () => {
    stubFetch({
      price: () => json({ data: { attributes: { total_reserve_in_usd: { [BONK]: '1.5' } } } }),
      pools: () => json({ data: [pool('base', BONK, '1')] }),
      pool: () => json({ data: { attributes: {} } }),
    });
    expect((await buildReport({}, BONK, NOW))!.liquidity.totalReserveUsd).toBe(1.5);
  });
  it('R53: a major pool still wins over an older dust pool', async () => {
    const r = await run(
      pool('a', BONK, '5000', { pool_created_at: '2026-06-01T00:00:00Z' }),
      pool('b', BONK, '10', { pool_created_at: '2020-01-01T00:00:00Z' }),
    );
    expect(r!.liquidity.oldestPoolCreatedAt).toBe('2026-06-01T00:00:00Z');
  });
});

describe('source switch', () => {
  it('uses the keyless host and no key header without CG_API_KEY', async () => {
    const calls = stubFetch();
    await buildReport({}, BONK, NOW);
    for (const c of calls) {
      expect(c.url.host).toBe('api.geckoterminal.com');
      expect(c.headers.get('x-cg-pro-api-key')).toBeNull();
      expect(c.headers.get('accept')).toBe('application/json');
    }
  });

  it('uses the Pro host and header with CG_API_KEY, never putting the key in the URL', async () => {
    const calls = stubFetch();
    await buildReport({ CG_API_KEY: 'secret-key' }, BONK, NOW);
    for (const c of calls) {
      expect(c.url.host).toBe('pro-api.coingecko.com');
      expect(c.url.pathname.startsWith('/api/v3/onchain/')).toBe(true);
      expect(c.headers.get('x-cg-pro-api-key')).toBe('secret-key');
      expect(c.url.href).not.toContain('secret-key');
    }
  });

  it('retries on keyless after a Pro 401, once, and sticks to keyless for that report', async () => {
    const calls = stubFetch();
    const real = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const u = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
        if (u.host === 'pro-api.coingecko.com') {
          calls.push({ url: u, headers: new Headers(init?.headers) });
          return json({ status: { error_code: 401 } }, 401);
        }
        return real(input, init);
      }),
    );
    const r = await buildReport({ CG_API_KEY: 'k' }, BONK, NOW);
    expect(r!.security.mintAuthority).toBe('no');
    expect(r!.partial).toEqual([]);
    const proCalls = calls.filter((c) => c.url.host === 'pro-api.coingecko.com');
    expect(proCalls.length).toBeGreaterThanOrEqual(1);
    expect(proCalls.length).toBeLessThanOrEqual(3); // first parallel wave only
    const keyless = calls.filter((c) => c.url.host === 'api.geckoterminal.com');
    expect(keyless.length).toBeGreaterThanOrEqual(4);
    // The last (dependent) call must not have gone back to Pro.
    expect(calls[calls.length - 1]!.url.host).toBe('api.geckoterminal.com');
  });

  it('also falls back on error code 10005', async () => {
    const calls = stubFetch();
    const real = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const u = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
        if (u.host === 'pro-api.coingecko.com') return json({ error: { status: 10005 }, status: { error_code: 10005 } }, 403);
        return real(input, init);
      }),
    );
    const r = await buildReport({ CG_API_KEY: 'k' }, BONK, NOW);
    expect(r!.partial).toEqual([]);
    expect(calls.some((c) => c.url.host === 'api.geckoterminal.com')).toBe(true);
  });
});

describe('R19b, R21, R22, R23', () => {
  it('returns null when info and pools are 404 and the pool route is 404, even if price fails', async () => {
    stubFetch({ price: () => json({}, 429) });
    expect(await buildReport({}, 'So11111111111111111111111111111111111111112', NOW)).toBeNull();
  });

  it('sends the configured key header to the configured base URL', async () => {
    const calls = stubFetch();
    await buildReport(
      { CG_API_KEY: 'demo', CG_KEY_HEADER: 'x-cg-demo-api-key', CG_BASE_URL: 'https://api.coingecko.com/api/v3' },
      BONK,
      NOW,
    );
    for (const c of calls) {
      expect(c.url.host).toBe('api.coingecko.com');
      expect(c.headers.get('x-cg-demo-api-key')).toBe('demo');
      expect(c.headers.get('x-cg-pro-api-key')).toBeNull();
    }
  });

  it('treats a resolved base mint that is not an address as unresolved', async () => {
    const bad = { data: { relationships: { base_token: { data: { id: 'solana_../admin' } } } } };
    stubFetch({ resolve: () => json(bad) });
    await expect(buildReport({}, POOL, NOW)).rejects.toBeInstanceOf(UpstreamError);
  });

  it('skips the pool detail call and marks pool partial when the top pool address is invalid', async () => {
    const calls = stubFetch({
      pools: () => json({ data: [{ id: 'x', attributes: { address: '', reserve_in_usd: '5000' } }] }),
    });
    const r = await buildReport({}, BONK, NOW);
    expect(r!.partial).toEqual(['pool']);
    expect(r!.liquidity.topPool!.lockedLiquidityPct).toBeNull();
    expect(calls.some((c) => c.url.pathname.includes('/pools/'))).toBe(false);
  });

  it('fetchPrices turns a timeout into UpstreamError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new DOMException('t', 'TimeoutError'); }));
    const err = await fetchPrices({}, [BONK]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UpstreamError);
    expect((err as UpstreamError).status).toBe(504);
  });
});

describe('fetchPrices', () => {
  it('chunks to 30 addresses per call and returns null for missing ones', async () => {
    const calls = stubFetch({
      price: (_id, url) => {
        const addrs = url.pathname.split('/').pop()!.split(',');
        return json({
          data: { attributes: { token_prices: Object.fromEntries(addrs.filter((a) => a !== 'missing').map((a) => [a, '1.5'])) } },
        });
      },
    });
    const addrs = Array.from({ length: 65 }, (_, i) => `addr${i}`);
    addrs[3] = 'missing';
    const out = await fetchPrices({}, addrs);
    expect(calls).toHaveLength(3);
    expect(Object.keys(out)).toHaveLength(65);
    expect(out['addr0']).toBe(1.5);
    expect(out['missing']).toBeNull();
  });

  it('I3, R109: gives no price to a token with under $1,000 in its pools, sub-$1 totals included', async () => {
    const reserves: Record<string, string> = {
      zeus: '0.789', // ZEUS on 2026-12-10: CoinGecko totals its pools at $0.79, yet it held "$17,902"
      notComputed: '0.0000001', // a total not computed yet (R61) still prices nothing anyone could sell
      dust: '1.64', // WORMS on 2026-12-10
      under: '999.99',
      edge: '1000',
      priced: '5000',
      liquid: '1308660.87',
    };
    stubFetch({
      price: () =>
        json({
          data: {
            attributes: {
              token_prices: Object.fromEntries([...Object.keys(reserves), 'noreserve'].map((a) => [a, '2.5'])),
              total_reserve_in_usd: reserves,
            },
          },
        }),
    });
    expect(await fetchPrices({}, [...Object.keys(reserves), 'noreserve'])).toEqual({
      zeus: null,
      notComputed: null,
      dust: null,
      under: null,
      edge: 2.5,
      priced: 2.5,
      liquid: 2.5,
      noreserve: 2.5,
    });
  });

  it('R109: a missing or unparseable total keeps the price', async () => {
    stubFetch({
      price: () =>
        json({
          data: {
            attributes: {
              token_prices: { missing: '2.5', garbled: '2.5', empty: '2.5', nulled: '2.5' },
              total_reserve_in_usd: { garbled: 'n/a', empty: '', nulled: null },
            },
          },
        }),
    });
    expect(await fetchPrices({}, ['missing', 'garbled', 'empty', 'nulled'])).toEqual({
      missing: 2.5,
      garbled: 2.5,
      empty: 2.5,
      nulled: 2.5,
    });
  });

  it('I3: the BONK and USDC fixtures keep their prices', async () => {
    stubFetch();
    const out = await fetchPrices({}, [BONK, USDC]);
    expect(out[BONK]).toBeCloseTo(0.00000188, 8);
    expect(out[USDC]).toBeCloseTo(0.99926, 4);
  });

  it('returns an empty record without calling upstream for no addresses', async () => {
    const calls = stubFetch();
    expect(await fetchPrices({}, [])).toEqual({});
    expect(calls).toHaveLength(0);
  });
});

describe('buildSnapshots', () => {
  it('makes exactly one price call in total and computes reds via evaluate', async () => {
    const calls = stubFetch();
    const env: Env = {};
    const snaps = await buildSnapshots(env, [BONK, USDC], NOW);
    expect(calls.filter((c) => c.url.pathname.includes('/simple/'))).toHaveLength(1);
    const priceCall = calls.find((c) => c.url.pathname.endsWith(`/token_price/${BONK},${USDC}`))!;
    expect(priceCall.url.searchParams.get('include_total_reserve_in_usd')).toBe('true');
    expect(snaps.map((s) => s.address)).toEqual([BONK, USDC]);
    const bonk = snaps[0]!;
    expect(bonk.symbol).toBe('Bonk');
    expect(bonk.priceUsd).toBeGreaterThan(0);
    expect(bonk.totalReserveUsd).toBeGreaterThan(1_000_000);
    expect(bonk.at).toBe(NOW.toISOString());
    const expected = evaluate((await buildReport(env, BONK, NOW))!, NOW).reds;
    expect(bonk.reds).toBe(expected);
    expect(bonk.priceUsd).toBeCloseTo(0.00000188, 8);
  });

  it('a price total that is not computed yet (below $1) falls back to the report value', async () => {
    stubFetch({
      price: () => json({ data: { attributes: { token_prices: { [BONK]: '1' }, total_reserve_in_usd: { [BONK]: '0.0000004' } } } }),
    });
    const report = (await buildReport({}, BONK, NOW))!;
    expect(report.liquidity.totalReserveUsd).toBeCloseTo(399667.4705, 3);
    const getReport = vi.fn(async () => report);
    const [snap] = await buildSnapshots({}, [BONK], NOW, getReport);
    expect(snap!.totalReserveUsd).toBeCloseTo(399667.4705, 3);
  });

  it('omits tokens whose report is null or throws, and uses the injected getter', async () => {
    stubFetch();
    const real = await buildReport({}, BONK, NOW);
    const getReport = vi.fn(async (_e: Env, a: string) => {
      if (a === USDC) return null;
      if (a === 'boom') throw new Error('x');
      return real;
    });
    const snaps = await buildSnapshots({}, [BONK, USDC, 'boom'], NOW, getReport);
    expect(snaps.map((s) => s.address)).toEqual([BONK]);
    expect(getReport).toHaveBeenCalledTimes(3);
  });

  it('I1: leaves out a token whose info or pools call failed, so its red flags are never undercounted', async () => {
    stubFetch();
    const full = (await buildReport({}, BONK, NOW))!;
    const withPartial = (partial: string[]) => ({ ...full, partial });
    const reports: Record<string, XrayReport> = {
      info: withPartial(['info']),
      pools: withPartial(['pools']),
      both: withPartial(['info', 'pools', 'price']),
      pool: withPartial(['pool']),
      token: withPartial(['token']),
    };
    const getReport = vi.fn(async (_e: Env, a: string) => reports[a]!);
    const snaps = await buildSnapshots({}, Object.keys(reports), NOW, getReport);
    // 'pool' only feeds the lock check, which is never red, and 'token' only the name: neither can hide a red flag.
    expect(snaps.map((s) => s.address)).toEqual(['pool', 'token']);
    expect(snaps[0]!.reds).toBe(evaluate(full, NOW).reds);
  });

  it('throws UpstreamError when the batch price call fails', async () => {
    stubFetch({ price: () => json({}, 500) });
    await expect(buildSnapshots({}, [BONK], NOW)).rejects.toBeInstanceOf(UpstreamError);
  });

  it('I2: a 10-token snapshot request costs 21 upstream calls, not 31, and every report still caches', async () => {
    const tokens = Array.from({ length: 10 }, (_, i) => `${BONK.slice(0, -1)}${'123456789A'[i]}`);
    const calls = stubFetch({ info: () => json(fx('bonk-info')), pools: () => json(fx('bonk-pools')) });
    const store = new Map<string, number>();
    const pending: Promise<unknown>[] = [];
    const deps: Deps = {
      buildReport,
      buildSnapshots,
      fetchPrices,
      cache: { get: async () => null, put: async (k, _v, ttl) => void store.set(k, ttl) },
      icon: new ArrayBuffer(0),
      limiter: null,
      now: () => NOW,
      waitUntil: (p) => void pending.push(p),
    };
    const req = new Request('https://worker.example/v1/snapshots', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ addresses: tokens }),
    });
    const res = await handle(req, {}, deps);
    await Promise.all(pending);
    const body = (await res.json()) as { snapshots: Snapshot[] };
    expect(body.snapshots).toHaveLength(10);
    // 1 batch price call, then info and pools per token; the top-pool detail (lock check only) is skipped.
    expect(calls).toHaveLength(21);
    expect(calls.filter((c) => /\/pools\/[^/]+$/.test(c.url.pathname))).toHaveLength(0);
    expect([...store.values()]).toEqual(Array(10).fill(900));
  });

  it('I2: the token check still makes the top-pool detail call, for the lock check', async () => {
    const calls = stubFetch();
    const r = await buildReport({}, BONK, NOW);
    expect(calls.filter((c) => /\/pools\/[^/]+$/.test(c.url.pathname))).toHaveLength(1);
    expect(r!.liquidity.topPool!.lockedLiquidityPct).toBe(0);
  });

  it('I2: snapshot mode leaves the lock unknown without marking the report partial, so the red flags match', async () => {
    stubFetch();
    const full = (await buildReport({}, BONK, NOW))!;
    const lean = (await buildReport({}, BONK, NOW, undefined, { snapshot: true }))!;
    expect(lean.partial).toEqual([]);
    expect(lean.liquidity.topPool!.lockedLiquidityPct).toBeNull();
    expect(lean.liquidity.topPool!.address).toBe(full.liquidity.topPool!.address);
    expect(evaluate(lean, NOW).reds).toBe(evaluate(full, NOW).reds);
  });

  it('runs at most 3 reports at a time', async () => {
    stubFetch();
    const real = await buildReport({}, BONK, NOW);
    let active = 0;
    let peak = 0;
    const getReport = async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return real;
    };
    await buildSnapshots({}, ['a', 'b', 'c', 'd', 'e', 'f', 'g'], NOW, getReport);
    expect(peak).toBe(3);
  });
});
