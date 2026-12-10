import { API_LIMITS, isSolanaAddress } from '@xray/shared';
import type { ApiError, ApiErrorCode, HealthResponse, PricesResponse, SnapshotsResponse, XrayReport } from '@xray/shared';
import type { buildReport, buildSnapshots } from './aggregate';
import { UpstreamError, type Env, type fetchPrices } from './cg';
import { assetLinks } from './identity';

/** Minimal string cache so tests can use a Map and production can use `caches.default`. */
export interface CacheLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, ttlSeconds: number): Promise<void>;
}

export interface Deps {
  buildReport: typeof buildReport;
  buildSnapshots: typeof buildSnapshots;
  fetchPrices: typeof fetchPrices;
  cache: CacheLike;
  /** The app icon PNG served at /icon.png, which wallets show beside the app's name. */
  icon: ArrayBuffer;
  /** Null when there is no rate-limit binding (local dev): everything is allowed. */
  limiter: { limit(opts: { key: string }): Promise<{ success: boolean }> } | null;
  now(): Date;
  waitUntil(p: Promise<unknown>): void;
  /** One line per request: method, route template, status, duration. Never addresses or IPs. */
  log?: (line: string) => void;
}

const MAX_BODY_BYTES = API_LIMITS.bodyMaxBytes;
const XRAY_TTL_S = 60;
const REPORT_TTL_S = 900;
const NEGATIVE_TTL_S = 60;
/** The price endpoint takes this many addresses per upstream call, so it is also the rate-limit unit. */
const PRICES_PER_UNIT = 30;
/** Both identity files change only with a deploy, so clients may keep them a while. */
const ASSET_LINKS_CACHE = 'public, max-age=3600';
const ICON_CACHE = 'public, max-age=86400';

type Route =
  | { kind: 'health' }
  | { kind: 'xray'; segment: string }
  | { kind: 'snapshots' }
  | { kind: 'prices' }
  | { kind: 'assetlinks' }
  | { kind: 'icon' }
  | { kind: 'none' };

const TEMPLATES: Record<Route['kind'], string> = {
  health: '/health',
  xray: '/v1/xray/:address',
  snapshots: '/v1/snapshots',
  prices: '/v1/prices',
  assetlinks: '/.well-known/assetlinks.json',
  icon: '/icon.png',
  none: '(unmatched)',
};

/**
 * Exact matching only: a trailing slash, extra segments, or a wrong method is "none" (404).
 * The xray segment stays raw; it must pass isSolanaAddress later and is never decoded.
 * Note the URL parser itself resolves a literal `..` / `%2e%2e` segment before we see it,
 * so those land on a different path and 404; `%2F` stays encoded and fails address validation.
 */
function match(method: string, pathname: string): Route {
  if (method === 'GET') {
    if (pathname === '/health') return { kind: 'health' };
    if (pathname === '/.well-known/assetlinks.json') return { kind: 'assetlinks' };
    if (pathname === '/icon.png') return { kind: 'icon' };
    const m = /^\/v1\/xray\/([^/]+)$/.exec(pathname);
    if (m) return { kind: 'xray', segment: m[1]! };
  } else if (method === 'POST') {
    if (pathname === '/v1/snapshots') return { kind: 'snapshots' };
    if (pathname === '/v1/prices') return { kind: 'prices' };
  }
  return { kind: 'none' };
}

const BASE_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'x-content-type-options': 'nosniff',
  'cache-control': 'no-store',
};

function json<T>(body: T, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...BASE_HEADERS, ...extra } });
}

const fail = (error: ApiErrorCode, status: number, extra?: Record<string, string>) => json<ApiError>({ error }, status, extra);

class BadRequest extends Error {}
class RateLimited extends Error {}

/** Reads at most MAX_BODY_BYTES, stopping early on a lying or missing content-length. */
async function readCapped(req: Request): Promise<string> {
  const declared = Number(req.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY_BYTES) throw new BadRequest();
  if (!req.body) return '';
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new BadRequest();
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return new TextDecoder().decode(all);
}

/** `{addresses: string[]}` with every entry a valid address; de-duplicated in order, 1..max. */
async function readAddresses(req: Request, max: number): Promise<string[]> {
  // Browsers can send text/plain cross-site without a preflight; refuse before reading anything.
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) throw new BadRequest();
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readCapped(req));
  } catch (e) {
    if (e instanceof BadRequest || e instanceof SyntaxError) throw new BadRequest();
    throw e;
  }
  const list = (parsed as { addresses?: unknown } | null)?.addresses;
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed) || !Array.isArray(list)) throw new BadRequest();
  if (!list.every((a): a is string => typeof a === 'string' && isSolanaAddress(a))) throw new BadRequest();
  const unique = [...new Set(list)];
  if (unique.length < 1 || unique.length > max) throw new BadRequest();
  return unique;
}

// ---- caching: failures of the cache never fail a request ----

type Cached = { report: XrayReport | null };

async function cacheRead(deps: Deps, key: string): Promise<Cached | null> {
  try {
    const raw = await deps.cache.get(key);
    return raw === null ? null : (JSON.parse(raw) as Cached);
  } catch {
    return null;
  }
}

function cacheWrite(deps: Deps, key: string, value: Cached, ttl: number): void {
  deps.waitUntil(deps.cache.put(key, JSON.stringify(value), ttl).catch(() => undefined));
}

async function xray(env: Env, deps: Deps, address: string): Promise<Response> {
  const key = `xray/${address}`;
  let hit = await cacheRead(deps, key);
  if (!hit) {
    hit = { report: await deps.buildReport(env, address, deps.now()) };
    // Negative results are cached too; degraded (partial) reports never are.
    if (!hit.report || hit.report.partial.length === 0) cacheWrite(deps, key, hit, XRAY_TTL_S);
  }
  return hit.report ? json(hit.report) : fail('not_found', 404);
}

async function snapshots(env: Env, deps: Deps, addresses: string[]): Promise<Response> {
  // Per-token reports live 900 s; prices stay fresh because buildSnapshots fetches them every time. Snapshot mode
  // skips the top-pool detail call (lock check only, never red), and only snapshots read these entries.
  const getReport: typeof deps.buildReport = async (e, address, now, prefetched) => {
    const key = `report900/${address}`;
    const hit = await cacheRead(deps, key);
    if (hit) return hit.report;
    const report = await deps.buildReport(e, address, now, prefetched, { snapshot: true });
    if (!report) cacheWrite(deps, key, { report }, NEGATIVE_TTL_S);
    else if (report.partial.length === 0) cacheWrite(deps, key, { report }, REPORT_TTL_S);
    return report;
  };
  return json<SnapshotsResponse>({ snapshots: await deps.buildSnapshots(env, addresses, deps.now(), getReport) });
}

function mapError(e: unknown): Response {
  if (e instanceof BadRequest) return fail('invalid_request', 400);
  if (e instanceof RateLimited) return fail('rate_limited', 429, { 'retry-after': '60' });
  if (e instanceof UpstreamError) {
    return e.status === 429 ? fail('rate_limited', 429, { 'retry-after': '30' }) : fail('upstream', 502);
  }
  return fail('internal', 500);
}

/** One limiter unit per call; a broken limiter must not take the API down, so it fails open. */
async function spend(deps: Deps, key: string, units: number): Promise<void> {
  if (!deps.limiter) return;
  for (let i = 0; i < units; i++) {
    let ok = true;
    try {
      ok = (await deps.limiter.limit({ key })).success;
    } catch {
      return;
    }
    if (!ok) throw new RateLimited();
  }
}

type Charge = (units: number) => Promise<void>;

async function dispatch(req: Request, env: Env, deps: Deps, route: Route, charge: Charge): Promise<Response> {
  switch (route.kind) {
    case 'health':
      return json<HealthResponse>({ ok: true, source: env.CG_API_KEY ? 'pro' : 'keyless' });
    case 'xray':
      if (!isSolanaAddress(route.segment)) return fail('invalid_address', 400);
      return xray(env, deps, route.segment);
    case 'snapshots': {
      const addresses = await readAddresses(req, API_LIMITS.snapshotsMax);
      await charge(addresses.length - 1); // one unit per token, the first was spent on arrival
      return snapshots(env, deps, addresses);
    }
    case 'prices': {
      const addresses = await readAddresses(req, API_LIMITS.pricesMax);
      await charge(Math.ceil(addresses.length / PRICES_PER_UNIT) - 1);
      return json<PricesResponse>({ prices: await deps.fetchPrices(env, addresses) });
    }
    case 'assetlinks': {
      // Served as exactly application/json, the type Digital Asset Links asks for.
      const statement = assetLinks(env.ANDROID_CERT_SHA256);
      if (!statement) return fail('not_found', 404);
      return json(statement, 200, { 'content-type': 'application/json', 'cache-control': ASSET_LINKS_CACHE });
    }
    case 'icon':
      // A copy per response: the bundled bytes live for the whole isolate and must never be handed over.
      return new Response(deps.icon.slice(0), {
        headers: { 'content-type': 'image/png', 'x-content-type-options': 'nosniff', 'cache-control': ICON_CACHE },
      });
    case 'none':
      return fail('not_found', 404);
  }
}

export async function handle(req: Request, env: Env, deps: Deps): Promise<Response> {
  const started = Date.now();
  const route = match(req.method, new URL(req.url).pathname);
  let res: Response;
  try {
    const ip = req.headers.get('cf-connecting-ip') ?? 'unknown';
    if (route.kind !== 'health') await spend(deps, ip, 1);
    res = await dispatch(req, env, deps, route, (units) => spend(deps, ip, units));
  } catch (e) {
    res = mapError(e);
  }
  deps.log?.(`${req.method} ${TEMPLATES[route.kind]} ${res.status} ${Date.now() - started}ms`);
  return res;
}
