import { describe, expect, it } from 'vitest';
import { MemoryCache, tieredCache } from '../src/cache';
import type { CacheLike } from '../src/http';

describe('MemoryCache', () => {
  it('expires entries after their ttl', async () => {
    let t = 0;
    const c = new MemoryCache(() => t);
    await c.put('a', '1', 60);
    t = 59_999;
    expect(await c.get('a')).toBe('1');
    t = 60_000;
    expect(await c.get('a')).toBeNull();
  });

  it('evicts the oldest-inserted entry beyond 500', async () => {
    const c = new MemoryCache(() => 0);
    for (let i = 0; i < 501; i++) await c.put(`k${i}`, String(i), 60);
    expect(await c.get('k0')).toBeNull();
    expect(await c.get('k1')).toBe('1');
    expect(await c.get('k500')).toBe('500');
  });

  it('treats a rewrite as newest', async () => {
    const c = new MemoryCache(() => 0, 2);
    await c.put('a', '1', 60);
    await c.put('b', '2', 60);
    await c.put('a', '3', 60);
    await c.put('c', '4', 60);
    expect(await c.get('b')).toBeNull();
    expect(await c.get('a')).toBe('3');
  });
});

const mapEdge = () => {
  const m = new Map<string, string>();
  return { m, get: async (k: string) => m.get(k) ?? null, put: async (k: string, v: string) => void m.set(k, v) } satisfies CacheLike & { m: Map<string, string> };
};

describe('tieredCache', () => {
  it('writes to both tiers and reads memory first', async () => {
    const mem = new MemoryCache(() => 0);
    const edge = mapEdge();
    const c = tieredCache(mem, edge, () => 0);
    await c.put('k', 'v', 60);
    expect(edge.m.size).toBe(1);
    expect(await mem.get('k')).toBe('v');
    expect(await c.get('k')).toBe('v');
  });

  it('repopulates memory from an edge hit with the remaining ttl', async () => {
    let t = 0;
    const edge = mapEdge();
    await tieredCache(new MemoryCache(() => t), edge, () => t).put('k', 'v', 60);
    t = 50_000;
    const mem = new MemoryCache(() => t); // fresh isolate
    const c = tieredCache(mem, edge, () => t);
    expect(await c.get('k')).toBe('v');
    t = 59_000;
    expect(await mem.get('k')).toBe('v');
    t = 60_000;
    expect(await mem.get('k')).toBeNull();
    expect(await c.get('k')).toBeNull(); // edge copy has expired too
  });

  it('still serves from memory when caches.default throws', async () => {
    const boom: CacheLike = { get: async () => { throw new Error('edge down'); }, put: async () => { throw new Error('edge down'); } };
    const c = tieredCache(new MemoryCache(() => 0), boom, () => 0);
    await c.put('k', 'v', 60);
    expect(await c.get('k')).toBe('v');
    expect(await c.get('missing')).toBeNull();
  });
});
