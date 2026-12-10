import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Snapshot, XrayReport } from '@xray/shared';
import { UpstreamError, type Env } from '../src/cg';
import { handle, type CacheLike, type Deps } from '../src/http';
import { assetLinks, InvalidCertConfig } from '../src/identity';

/** The identity icon exactly as wrangler bundles it (a Data module is the file's bytes as an ArrayBuffer). */
const ICON_FILE = readFileSync(join(import.meta.dirname, '..', 'src', 'icon.png'));
const ICON = ICON_FILE.buffer.slice(ICON_FILE.byteOffset, ICON_FILE.byteOffset + ICON_FILE.byteLength) as ArrayBuffer;

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const POOL = '5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9';
const NOW = new Date('2026-12-09T12:00:00Z');
const BASE = 'https://worker.example';

const report = (address: string) => ({ address, partial: [], token: { symbol: 'T' } }) as unknown as XrayReport;
const snap = (address: string): Snapshot => ({ address, symbol: 'T', priceUsd: 1, totalReserveUsd: 2, reds: 0, at: NOW.toISOString() });

function mapCache(): CacheLike & { store: Map<string, { value: string; ttl: number }> } {
  const store = new Map<string, { value: string; ttl: number }>();
  return {
    store,
    get: async (k) => store.get(k)?.value ?? null,
    put: async (k, value, ttl) => void store.set(k, { value, ttl }),
  };
}

function setup(over: Partial<Deps> = {}, env: Env = {}) {
  const pending: Promise<unknown>[] = [];
  const deps = {
    buildReport: vi.fn(async (_e: Env, a: string) => report(a)),
    buildSnapshots: vi.fn(async (_e: Env, addrs: string[]) => addrs.map(snap)),
    fetchPrices: vi.fn(async (_e: Env, addrs: string[]) => Object.fromEntries(addrs.map((a) => [a, 1.5]))),
    cache: mapCache(),
    icon: ICON,
    limiter: { limit: vi.fn(async () => ({ success: true })) },
    now: () => NOW,
    waitUntil: (p: Promise<unknown>) => void pending.push(p),
    ...over,
  } as Deps & { cache: ReturnType<typeof mapCache> };
  const call = async (path: string, init?: RequestInit) => {
    const res = await handle(new Request(BASE + path, init), env, deps);
    await Promise.all(pending);
    return res;
  };
  return { deps, call };
}

const post = (path: string, body: unknown, headers: Record<string, string> = {}) => ({
  path,
  init: { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers } },
});

function expectHeaders(res: Response) {
  expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
  expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect([...res.headers.keys()].filter((k) => k.startsWith('access-control-'))).toEqual([]);
}

describe('health', () => {
  it('reports keyless without a key and never touches the limiter', async () => {
    const { call, deps } = setup();
    const res = await call('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, source: 'keyless' });
    expect(deps.limiter!.limit).not.toHaveBeenCalled();
  });

  it('reports pro with a key and does not leak it', async () => {
    const { call } = setup({}, { CG_API_KEY: 'CG-secret-key' });
    const text = await (await call('/health')).text();
    expect(JSON.parse(text)).toEqual({ ok: true, source: 'pro' });
    expect(text).not.toContain('secret');
  });
});

describe('GET /v1/xray/:address', () => {
  it('returns the report as 200', async () => {
    const { call } = setup();
    const res = await call(`/v1/xray/${USDC}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ address: USDC });
    expectHeaders(res);
  });

  it('serves a second identical request from the cache', async () => {
    const { call, deps } = setup();
    const a = await call(`/v1/xray/${USDC}`);
    const b = await call(`/v1/xray/${USDC}`);
    expect(deps.buildReport).toHaveBeenCalledTimes(1);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(await b.text()).toBe(await a.text());
    expect(deps.cache.store.get(`xray/${USDC}`)?.ttl).toBe(60);
  });

  it('returns 404 not_found and caches the negative result', async () => {
    const { call, deps } = setup({ buildReport: vi.fn(async () => null) });
    const a = await call(`/v1/xray/${USDC}`);
    expect(a.status).toBe(404);
    expect(await a.json()).toEqual({ error: 'not_found' });
    const b = await call(`/v1/xray/${USDC}`);
    expect(b.status).toBe(404);
    expect(deps.buildReport).toHaveBeenCalledTimes(1);
    expectHeaders(b);
  });

  it('does not cache upstream failures', async () => {
    const buildReport = vi.fn(async () => {
      throw new UpstreamError(500, 'secret upstream detail');
    });
    const { call, deps } = setup({ buildReport });
    await call(`/v1/xray/${USDC}`);
    await call(`/v1/xray/${USDC}`);
    expect(deps.buildReport).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['not-an-address'],
    ['..%2F..%2Fetc'],
    [`${USDC}%00`],
    [`${USDC}%20`],
    ['0OIl'],
  ])('rejects %s with 400 invalid_address and never calls upstream', async (seg) => {
    const { call, deps } = setup();
    const res = await call(`/v1/xray/${seg}`);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_address' });
    expect(deps.buildReport).not.toHaveBeenCalled();
    expectHeaders(res);
  });

  it('answers 404 (not 400) for extra segments and a trailing slash', async () => {
    const { call, deps } = setup();
    for (const p of [`/v1/xray/${USDC}/extra`, `/v1/xray/${USDC}/`, '/v1/xray/%2e%2e', '/v1/xray', '/v1/xray/']) {
      const res = await call(p);
      expect(res.status, p).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
    }
    expect(deps.buildReport).not.toHaveBeenCalled();
  });

  it('maps an upstream 429 to 429 with Retry-After 30', async () => {
    const { call } = setup({ buildReport: vi.fn(async () => { throw new UpstreamError(429, 'key abc leaked'); }) });
    const res = await call(`/v1/xray/${USDC}`);
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('30');
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: 'rate_limited' });
    expect(text).not.toContain('abc');
  });

  it.each([500, 504, 502])('maps an upstream %i to 502 upstream', async (status) => {
    const { call } = setup({ buildReport: vi.fn(async () => { throw new UpstreamError(status, 'boom detail'); }) });
    const res = await call(`/v1/xray/${USDC}`);
    expect(res.status).toBe(502);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: 'upstream' });
    expect(text).not.toContain('boom');
  });

  it('maps an unexpected exception to 500 internal without details', async () => {
    const { call } = setup({ buildReport: vi.fn(async () => { throw new Error('stack trace here'); }) });
    const res = await call(`/v1/xray/${USDC}`);
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: 'internal' });
    expect(text).not.toContain('stack');
  });
});

describe('POST /v1/snapshots', () => {
  it('returns snapshots for valid addresses, deduplicated in order', async () => {
    const { call, deps } = setup();
    const { path, init } = post('/v1/snapshots', { addresses: [USDC, BONK, USDC] });
    const res = await call(path, init);
    expect(res.status).toBe(200);
    expect((await res.json()) as { snapshots: Snapshot[] }).toEqual({ snapshots: [snap(USDC), snap(BONK)] });
    expect(vi.mocked(deps.buildSnapshots).mock.calls[0]![1]).toEqual([USDC, BONK]);
    expectHeaders(res);
  });

  it('rejects 11 addresses and 0 addresses', async () => {
    const { call, deps } = setup();
    const eleven = Array.from({ length: 11 }, (_, i) => `${USDC.slice(0, -1)}${'123456789AB'[i]}`);
    for (const addresses of [eleven, []]) {
      const { path, init } = post('/v1/snapshots', { addresses });
      const res = await call(path, init);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid_request' });
    }
    expect(deps.buildSnapshots).not.toHaveBeenCalled();
  });

  it('counts the limit after de-duplication', async () => {
    const { call } = setup();
    const { path, init } = post('/v1/snapshots', { addresses: Array(11).fill(USDC) });
    expect((await call(path, init)).status).toBe(200);
  });

  it.each([
    ['malformed json', '{nope'],
    ['an array body', '[]'],
    ['null body', 'null'],
    ['missing field', '{}'],
    ['addresses not an array', '{"addresses":"x"}'],
    ['non-string entry', JSON.stringify({ addresses: [USDC, 5] })],
    ['invalid address', JSON.stringify({ addresses: ['nope'] })],
  ])('rejects %s with 400 invalid_request', async (_n, body) => {
    const { call, deps } = setup();
    const { path, init } = post('/v1/snapshots', body);
    const res = await call(path, init);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_request' });
    expect(deps.buildSnapshots).not.toHaveBeenCalled();
  });

  it('rejects a 9 KB body by content-length and by actual size', async () => {
    const { call, deps } = setup();
    const big = JSON.stringify({ addresses: [USDC], pad: 'x'.repeat(9 * 1024) });
    const withHeader = await call('/v1/snapshots', { method: 'POST', body: big, headers: { 'content-type': 'application/json', 'content-length': String(big.length) } });
    expect(withHeader.status).toBe(400);
    const lying = await call('/v1/snapshots', { method: 'POST', body: big, headers: { 'content-type': 'application/json', 'content-length': '10' } });
    expect(lying.status).toBe(400);
    expect(deps.buildSnapshots).not.toHaveBeenCalled();
  });

  it('reuses cached per-token reports within the TTL', async () => {
    const { call, deps } = setup();
    // wire the real-ish behaviour: buildSnapshots invokes the getter it is given
    vi.mocked(deps.buildSnapshots).mockImplementation(async (env, addrs, now, getReport) => {
      const out: Snapshot[] = [];
      for (const a of addrs) {
        const r = await getReport!(env, a, now);
        if (r) out.push(snap(a));
      }
      return out;
    });
    const { path, init } = post('/v1/snapshots', { addresses: [USDC, BONK] });
    await call(path, init);
    expect(deps.buildReport).toHaveBeenCalledTimes(2);
    await call(path, init);
    expect(deps.buildReport).toHaveBeenCalledTimes(2);
    expect(deps.cache.store.get(`report900/${USDC}`)?.ttl).toBe(900);
    // a new token still fetches
    const next = post('/v1/snapshots', { addresses: [USDC, POOL] });
    await call(next.path, next.init);
    expect(deps.buildReport).toHaveBeenCalledTimes(3);
  });

  it('passes prefetched prices through to buildReport on a cache miss', async () => {
    const { call, deps } = setup();
    const prefetched = { token_prices: { [USDC]: '1' } };
    vi.mocked(deps.buildSnapshots).mockImplementation(async (env, addrs, now, getReport) => {
      await getReport!(env, addrs[0]!, now, prefetched);
      return [];
    });
    const { path, init } = post('/v1/snapshots', { addresses: [USDC] });
    await call(path, init);
    expect(vi.mocked(deps.buildReport).mock.calls[0]![3]).toBe(prefetched);
  });
});

describe('POST /v1/prices', () => {
  it('returns the price map', async () => {
    const { call, deps } = setup();
    const { path, init } = post('/v1/prices', { addresses: [USDC, BONK, USDC] });
    const res = await call(path, init);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ prices: { [USDC]: 1.5, [BONK]: 1.5 } });
    expect(vi.mocked(deps.fetchPrices).mock.calls[0]![1]).toEqual([USDC, BONK]);
  });

  it('allows 100 and rejects 101 distinct addresses', async () => {
    const { call, deps } = setup();
    const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    const gen = (n: number) => Array.from({ length: n }, (_, i) => USDC.slice(0, -2) + alphabet[Math.floor(i / 50)]! + alphabet[i % 50]!);
    const ok = post('/v1/prices', { addresses: gen(100) });
    expect((await call(ok.path, ok.init)).status).toBe(200);
    const bad = post('/v1/prices', { addresses: gen(101) });
    const res = await call(bad.path, bad.init);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_request' });
    expect(deps.fetchPrices).toHaveBeenCalledTimes(1);
  });

  it('maps an upstream failure to 502', async () => {
    const { call } = setup({ fetchPrices: vi.fn(async () => { throw new UpstreamError(504); }) });
    const { path, init } = post('/v1/prices', { addresses: [USDC] });
    const res = await call(path, init);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'upstream' });
  });
});

describe('partial and negative caching', () => {
  const partial = (a: string) => ({ ...report(a), partial: ['info'] }) as XrayReport;

  it('never caches a partial report on xray', async () => {
    const { call, deps } = setup({ buildReport: vi.fn(async (_e: Env, a: string) => partial(a)) });
    await call(`/v1/xray/${USDC}`);
    await call(`/v1/xray/${USDC}`);
    expect(deps.buildReport).toHaveBeenCalledTimes(2);
    expect(deps.cache.store.size).toBe(0);
  });

  it('never caches a partial report on snapshots', async () => {
    const { call, deps } = setup({ buildReport: vi.fn(async (_e: Env, a: string) => partial(a)) });
    vi.mocked(deps.buildSnapshots).mockImplementation(async (env, addrs, now, getReport) => {
      for (const a of addrs) await getReport!(env, a, now);
      return [];
    });
    const { path, init } = post('/v1/snapshots', { addresses: [USDC] });
    await call(path, init);
    await call(path, init);
    expect(deps.buildReport).toHaveBeenCalledTimes(2);
    expect(deps.cache.store.size).toBe(0);
  });

  it('caches a null snapshot report for 60 s and serves it from cache', async () => {
    const { call, deps } = setup({ buildReport: vi.fn(async () => null) });
    vi.mocked(deps.buildSnapshots).mockImplementation(async (env, addrs, now, getReport) => {
      for (const a of addrs) await getReport!(env, a, now);
      return [];
    });
    const { path, init } = post('/v1/snapshots', { addresses: [USDC] });
    await call(path, init);
    await call(path, init);
    expect(deps.buildReport).toHaveBeenCalledTimes(1);
    expect(deps.cache.store.get(`report900/${USDC}`)?.ttl).toBe(60);
  });
});

describe('content type', () => {
  it('rejects a non-JSON content-type without reading the body', async () => {
    const { call, deps } = setup();
    const req = new Request(BASE + '/v1/prices', { method: 'POST', body: JSON.stringify({ addresses: [USDC] }), headers: { 'content-type': 'text/plain' } });
    const res = await handle(req, {}, deps);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_request' });
    expect(req.bodyUsed).toBe(false);
    expect(deps.fetchPrices).not.toHaveBeenCalled();
    const ok = post('/v1/prices', { addresses: [USDC] }, { 'content-type': 'application/json; charset=utf-8' });
    expect((await call(ok.path, ok.init)).status).toBe(200);
  });
});

describe('weighted rate limiting', () => {
  const addrs = (n: number) => Array.from({ length: n }, (_, i) => USDC.slice(0, -2) + '1' + 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'[i]!);

  it('charges one unit per snapshot address', async () => {
    const { call, deps } = setup();
    const { path, init } = post('/v1/snapshots', { addresses: addrs(10) });
    expect((await call(path, init)).status).toBe(200);
    expect(deps.limiter!.limit).toHaveBeenCalledTimes(10);
  });

  it('stops at the first denial and does no upstream work', async () => {
    let n = 0;
    const limit = vi.fn(async () => ({ success: ++n < 4 }));
    const { call, deps } = setup({ limiter: { limit } });
    const { path, init } = post('/v1/snapshots', { addresses: addrs(10) });
    const res = await call(path, init);
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
    expect(limit).toHaveBeenCalledTimes(4);
    expect(deps.buildSnapshots).not.toHaveBeenCalled();
  });

  it('charges ceil(n/30) units for prices', async () => {
    const { call, deps } = setup();
    const { path, init } = post('/v1/prices', { addresses: addrs(31) });
    expect((await call(path, init)).status).toBe(200);
    expect(deps.limiter!.limit).toHaveBeenCalledTimes(2);
  });

  it('charges one unit for xray', async () => {
    const { call, deps } = setup();
    await call(`/v1/xray/${USDC}`);
    expect(deps.limiter!.limit).toHaveBeenCalledTimes(1);
  });
});

// Made-up fingerprints in the form keytool and `gradlew signingReport` print: 32 bytes, upper-case hex, colons.
const CERT_A = Array(32).fill('AB').join(':');
const CERT_B = Array.from({ length: 32 }, (_, i) => i.toString(16).toUpperCase().padStart(2, '0')).join(':');
const ASSET_LINKS = '/.well-known/assetlinks.json';
/** The React Native template debug.keystore's SHA-256, as `gradlew signingReport` prints it; the key is public. */
const RN_DEBUG_CERT = 'FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C';
const APP_JSON = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'app', 'app.json'), 'utf8')) as {
  expo: { android: { package: string } };
};

function expectNoCoinGecko(deps: Deps) {
  expect(deps.buildReport).not.toHaveBeenCalled();
  expect(deps.buildSnapshots).not.toHaveBeenCalled();
  expect(deps.fetchPrices).not.toHaveBeenCalled();
}

describe('GET /.well-known/assetlinks.json', () => {
  it("states that the app signed with the configured certs may act for this site, as Digital Asset Links expects", async () => {
    const { call } = setup({}, { ANDROID_CERT_SHA256: `${CERT_A},${CERT_B}` });
    const res = await call(ASSET_LINKS);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/json');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
    expect([...res.headers.keys()].filter((k) => k.startsWith('access-control-'))).toEqual([]);
    expect(await res.json()).toEqual([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: { namespace: 'android_app', package_name: 'com.chsidev.tokenxray', sha256_cert_fingerprints: [CERT_A, CERT_B] },
      },
    ]);
  });

  it('names the package app.json builds', async () => {
    const { call } = setup({}, { ANDROID_CERT_SHA256: CERT_A });
    const [statement] = (await (await call(ASSET_LINKS)).json()) as [{ target: { package_name: string } }];
    expect(statement.target.package_name).toBe(APP_JSON.expo.android.package);
  });

  it('accepts spaces, a trailing comma and lower case, and lists each cert once, upper-cased', async () => {
    const { call } = setup({}, { ANDROID_CERT_SHA256: ` ${CERT_A.toLowerCase()} , ${CERT_B},${CERT_A},` });
    const [statement] = (await (await call(ASSET_LINKS)).json()) as [{ target: { sha256_cert_fingerprints: string[] } }];
    expect(statement.target.sha256_cert_fingerprints).toEqual([CERT_A, CERT_B]);
  });

  it.each([[undefined], [''], ['  '], [' , ']])('answers 404 when no cert is configured (%j), never an empty list', async (value) => {
    const { call } = setup({}, value === undefined ? {} : { ANDROID_CERT_SHA256: value });
    const res = await call(ASSET_LINKS);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
    expectHeaders(res);
  });

  it.each([
    ['too short', 'AB:CD'],
    ['not hex', CERT_A.replace('AB', 'GZ')],
    ['no colons', CERT_A.replaceAll(':', '')],
    ['33 bytes', `${CERT_A}:00`],
    ['one bad among good', `${CERT_A},nope`],
  ])('refuses to publish a malformed cert (%s): 500 without details, not a statement wallets would reject', async (_why, value) => {
    const { call } = setup({}, { ANDROID_CERT_SHA256: value });
    const res = await call(ASSET_LINKS);
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: 'internal' });
    expect(text).not.toContain('AB');
  });

  // The React Native template's debug.keystore ships in every Expo/RN project, so anyone can sign with it. A release
  // built with it (for example after a signing mix-up) must never get this site's Digital Asset Links.
  it.each([
    ['alone', RN_DEBUG_CERT],
    ['next to a real cert', `${CERT_A},${RN_DEBUG_CERT}`],
    ['in lower case', RN_DEBUG_CERT.toLowerCase()],
  ])('refuses to vouch for the public React Native debug key (%s): 500 without details', async (_how, value) => {
    const { call } = setup({}, { ANDROID_CERT_SHA256: value });
    const res = await call(ASSET_LINKS);
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: 'internal' });
    expect(text).not.toContain('FA:C6');
  });

  it('treats the public debug key as a configuration error, like a malformed cert', () => {
    expect(() => assetLinks(RN_DEBUG_CERT)).toThrow(InvalidCertConfig);
    expect(() => assetLinks(`${CERT_B},${RN_DEBUG_CERT.toLowerCase()}`)).toThrow(InvalidCertConfig);
    expect(assetLinks(CERT_B)?.[0].target.sha256_cert_fingerprints).toEqual([CERT_B]);
  });

  it('answers only an exact GET', async () => {
    const { call } = setup({}, { ANDROID_CERT_SHA256: CERT_A });
    const cases: [string, RequestInit | undefined][] = [
      [ASSET_LINKS, { method: 'POST', body: '{}' }],
      [ASSET_LINKS, { method: 'HEAD' }],
      [ASSET_LINKS, { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }],
      [`${ASSET_LINKS}/`, undefined],
      ['/.well-known/', undefined],
      ['/assetlinks.json', undefined],
    ];
    for (const [path, init] of cases) {
      expect((await call(path, init)).status, `${init?.method ?? 'GET'} ${path}`).toBe(404);
    }
  });

  it('spends one rate-limit unit, like every route but /health, and never calls CoinGecko', async () => {
    const { call, deps } = setup({}, { ANDROID_CERT_SHA256: CERT_A });
    expect((await call(ASSET_LINKS)).status).toBe(200);
    expect(deps.limiter!.limit).toHaveBeenCalledTimes(1);
    expectNoCoinGecko(deps);
  });

  it('answers 429 when the caller is over the limit', async () => {
    const { call } = setup({ limiter: { limit: vi.fn(async () => ({ success: false })) } }, { ANDROID_CERT_SHA256: CERT_A });
    const res = await call(ASSET_LINKS);
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
  });
});

/** Width and height from a PNG's IHDR chunk, after checking the PNG signature. */
function pngSize(bytes: Uint8Array): { width: number; height: number } {
  expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(new TextDecoder().decode(bytes.subarray(12, 16))).toBe('IHDR');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

describe('GET /icon.png', () => {
  it('serves the bundled app icon as a PNG, cacheable', async () => {
    const { call } = setup();
    const res = await call('/icon.png');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cache-control')).toBe('public, max-age=86400');
    expect([...res.headers.keys()].filter((k) => k.startsWith('access-control-'))).toEqual([]);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array(ICON_FILE));
  });

  it('serves the same bytes on every request and leaves the bundled copy intact', async () => {
    const { call, deps } = setup();
    for (let i = 0; i < 3; i++) {
      expect(new Uint8Array(await (await call('/icon.png')).arrayBuffer())).toEqual(new Uint8Array(ICON_FILE));
    }
    // A detached (transferred) buffer reads as 0 bytes.
    expect(deps.icon.byteLength).toBe(ICON_FILE.byteLength);
  });

  it('is a small square icon: at most 512 px and 64 KB', () => {
    const { width, height } = pngSize(ICON_FILE);
    expect(width).toBe(height);
    expect(width).toBeLessThanOrEqual(512);
    expect(width).toBeGreaterThanOrEqual(128);
    expect(ICON_FILE.byteLength).toBeLessThanOrEqual(64 * 1024);
  });

  it('answers only an exact GET', async () => {
    const { call } = setup();
    for (const [path, init] of [
      ['/icon.png', { method: 'POST', body: '{}' }],
      ['/icon.png', { method: 'HEAD' }],
      ['/icon.png/', undefined],
      ['/icon.PNG', undefined],
      ['/favicon.ico', undefined],
    ] as const) {
      expect((await call(path, init)).status, `${init?.method ?? 'GET'} ${path}`).toBe(404);
    }
  });

  it('spends one rate-limit unit, like every route but /health, and never calls CoinGecko', async () => {
    const { call, deps } = setup();
    expect((await call('/icon.png')).status).toBe(200);
    expect(deps.limiter!.limit).toHaveBeenCalledTimes(1);
    expectNoCoinGecko(deps);
  });
});

describe('routing and CORS', () => {
  it('answers 404 for unknown paths, wrong methods and OPTIONS, with no CORS headers', async () => {
    const { call } = setup();
    const cases: [string, RequestInit | undefined][] = [
      ['/nope', undefined],
      ['/', undefined],
      ['/health/', undefined],
      ['/v1/snapshots', undefined],
      ['/v1/prices', { method: 'GET' }],
      ['/health', { method: 'POST', body: '{}' }],
      [`/v1/xray/${USDC}`, { method: 'POST', body: '{}' }],
      [`/v1/xray/${USDC}`, { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }],
      ['/v1/snapshots', { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' } }],
      ['/health', { method: 'GET', headers: { origin: 'https://evil.example' } }],
    ];
    for (const [path, init] of cases) {
      const res = await call(path, init);
      if (path === '/health' && (!init || init.method === 'GET')) {
        expect(res.status).toBe(200);
      } else {
        expect(res.status, `${init?.method ?? 'GET'} ${path}`).toBe(404);
        expect(await res.json()).toEqual({ error: 'not_found' });
      }
      expect(res.headers.get('access-control-allow-origin')).toBeNull();
      expectHeaders(res);
    }
  });
});

describe('rate limiting', () => {
  it('keys the limiter by cf-connecting-ip', async () => {
    const { call, deps } = setup();
    await call(`/v1/xray/${USDC}`, { headers: { 'cf-connecting-ip': '203.0.113.7' } });
    expect(deps.limiter!.limit).toHaveBeenCalledWith({ key: '203.0.113.7' });
  });

  it("falls back to the key 'unknown' without the header", async () => {
    const { call, deps } = setup();
    await call('/v1/prices', { method: 'POST', body: '{}' });
    expect(deps.limiter!.limit).toHaveBeenCalledWith({ key: 'unknown' });
  });

  it('answers 429 with Retry-After 60 when denied, before doing any work', async () => {
    const { call, deps } = setup({ limiter: { limit: vi.fn(async () => ({ success: false })) } });
    for (const [path, init] of [[`/v1/xray/${USDC}`, undefined], ...[post('/v1/snapshots', { addresses: [USDC] })].map((p) => [p.path, p.init] as const)] as const) {
      const res = await call(path, init);
      expect(res.status).toBe(429);
      expect(res.headers.get('retry-after')).toBe('60');
      expect(await res.json()).toEqual({ error: 'rate_limited' });
      expectHeaders(res);
    }
    expect(deps.buildReport).not.toHaveBeenCalled();
    expect(deps.buildSnapshots).not.toHaveBeenCalled();
  });

  it('allows everything when there is no limiter binding', async () => {
    const { call } = setup({ limiter: null });
    expect((await call(`/v1/xray/${USDC}`)).status).toBe(200);
  });

  it('limits unknown routes too, but not /health', async () => {
    const { call, deps } = setup();
    await call('/nope');
    expect(deps.limiter!.limit).toHaveBeenCalledTimes(1);
  });
});

describe('logging', () => {
  it('logs one line with method, route template, status and ms, and no address or IP', async () => {
    const log = vi.fn();
    const { call } = setup({ log });
    await call(`/v1/xray/${USDC}`, { headers: { 'cf-connecting-ip': '203.0.113.7' } });
    expect(log).toHaveBeenCalledTimes(1);
    const line = String(log.mock.calls[0]![0]);
    expect(line).toMatch(/^GET \/v1\/xray\/:address 200 \d+ms$/);
    expect(line).not.toContain(USDC);
    expect(line).not.toContain('203.0.113.7');
  });

  it('logs the identity routes by their own templates', async () => {
    const log = vi.fn();
    const { call } = setup({ log }, { ANDROID_CERT_SHA256: CERT_A });
    await call(ASSET_LINKS);
    await call('/icon.png');
    expect(log.mock.calls.map(([line]) => String(line).replace(/ \d+ms$/, ''))).toEqual([
      'GET /.well-known/assetlinks.json 200',
      'GET /icon.png 200',
    ]);
  });
});
