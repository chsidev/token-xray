import type { CacheLike } from './http';

const MAX_ENTRIES = 500;

/** Per-isolate TTL map: bounded, oldest-inserted evicted first, expired entries dropped on read. */
export class MemoryCache implements CacheLike {
  private readonly store = new Map<string, { value: string; expiresAt: number }>();

  constructor(
    private readonly clock: () => number = Date.now,
    private readonly max = MAX_ENTRIES,
  ) {}

  async get(key: string): Promise<string | null> {
    const hit = this.store.get(key);
    if (!hit) return null;
    if (hit.expiresAt <= this.clock()) {
      this.store.delete(key);
      return null;
    }
    return hit.value;
  }

  async put(key: string, value: string, ttlSeconds: number): Promise<void> {
    this.store.delete(key); // re-inserting moves the key to the newest position
    this.store.set(key, { value, expiresAt: this.clock() + ttlSeconds * 1000 });
    while (this.store.size > this.max) this.store.delete(this.store.keys().next().value!);
  }
}

/**
 * Memory first, then the edge cache (which only works on a custom domain, not *.workers.dev).
 * The edge copy carries its absolute expiry, so an edge hit repopulates memory with the REMAINING ttl.
 * Edge errors and malformed edge entries are swallowed: a cache failure never fails a request.
 */
export function tieredCache(memory: CacheLike, edge: CacheLike, clock: () => number = Date.now): CacheLike {
  return {
    async get(key) {
      const local = await memory.get(key);
      if (local !== null) return local;
      try {
        const raw = await edge.get(key);
        if (raw === null) return null;
        const { v, exp } = JSON.parse(raw) as { v: string; exp: number };
        const remaining = Math.ceil((exp - clock()) / 1000);
        if (typeof v !== 'string' || remaining <= 0) return null;
        await memory.put(key, v, remaining);
        return v;
      } catch {
        return null;
      }
    },
    async put(key, value, ttlSeconds) {
      await memory.put(key, value, ttlSeconds);
      try {
        await edge.put(key, JSON.stringify({ v: value, exp: clock() + ttlSeconds * 1000 }), ttlSeconds);
      } catch {
        // swallowed
      }
    },
  };
}
