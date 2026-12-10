import { buildReport, buildSnapshots } from './aggregate';
import { fetchPrices, type Env } from './cg';
import { MemoryCache, tieredCache } from './cache';
import { handle, type CacheLike } from './http';
// Bundled as bytes by the Data rule in wrangler.toml; `npm run assets:brand` (app/) renders it from the brand mark.
import icon from './icon.png';

/** `caches.default` is keyed by URL; these synthetic URLs are never fetched. */
const CACHE_ORIGIN = 'https://cache.token-xray.internal/';

const edgeCache: CacheLike = {
  async get(key) {
    const hit = await caches.default.match(CACHE_ORIGIN + key);
    return hit ? hit.text() : null;
  },
  async put(key, value, ttlSeconds) {
    await caches.default.put(CACHE_ORIGIN + key, new Response(value, { headers: { 'cache-control': `max-age=${ttlSeconds}` } }));
  },
};

const cache = tieredCache(new MemoryCache(), edgeCache);

export default {
  fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return handle(req, env, {
      buildReport,
      buildSnapshots,
      fetchPrices,
      cache,
      icon,
      limiter: env.RL ?? null,
      now: () => new Date(),
      waitUntil: (p) => ctx.waitUntil(p),
      log: (line) => console.log(line),
    });
  },
} satisfies ExportedHandler<Env>;
