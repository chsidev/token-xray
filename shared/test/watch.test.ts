import { describe, expect, it } from 'vitest';
import { diffSnapshots, type Snapshot } from '../src';

const snap = (over: Partial<Snapshot> = {}): Snapshot => ({
  address: 'ADDR',
  symbol: 'BONK',
  priceUsd: 1,
  totalReserveUsd: 6200,
  reds: 2,
  at: '2026-12-09T12:00:00Z',
  ...over,
});

describe('diffSnapshots', () => {
  it('flags a liquidity drop of 30% or more', () => {
    const e = diffSnapshots(snap(), snap({ totalReserveUsd: 2230 }));
    expect(e).toEqual({
      address: 'ADDR',
      kind: 'liquidity_drop',
      title: 'BONK: liquidity fell 64%',
      body: 'Liquidity dropped from $6,200 to $2,230 since the last check.',
    });
  });
  it('flags a price drop', () => {
    const e = diffSnapshots(snap(), snap({ priceUsd: 0.65 }));
    expect(e?.kind).toBe('price_drop');
    expect(e?.title).toBe('BONK: price fell 35%');
    expect(e?.body).toBe('Price dropped from $1 to $0.65 since the last check.');
  });
  it('flags a new red flag with the new count', () => {
    const e = diffSnapshots(snap(), snap({ reds: 3 }));
    expect(e?.kind).toBe('new_red_flag');
    expect(e?.body).toBe('It now has 3 red flags, up from 2.');
  });
  it('prioritises liquidity_drop > new_red_flag > price_drop', () => {
    const all = snap({ totalReserveUsd: 1000, priceUsd: 0.5, reds: 3 });
    expect(diffSnapshots(snap(), all)?.kind).toBe('liquidity_drop');
    expect(diffSnapshots(snap(), { ...all, totalReserveUsd: 6200 })?.kind).toBe('new_red_flag');
    expect(diffSnapshots(snap(), { ...all, totalReserveUsd: 6200, reds: 2 })?.kind).toBe('price_drop');
  });
  it('ignores small drops and rises', () => {
    expect(diffSnapshots(snap(), snap({ totalReserveUsd: 5580 }))).toBeNull();
    expect(diffSnapshots(snap(), snap({ totalReserveUsd: 9000, priceUsd: 2, reds: 1 }))).toBeNull();
  });
  it('skips a metric when either side is null', () => {
    expect(diffSnapshots(snap({ totalReserveUsd: null }), snap({ totalReserveUsd: 100 }))).toBeNull();
    expect(diffSnapshots(snap(), snap({ totalReserveUsd: null }))).toBeNull();
    expect(diffSnapshots(snap({ priceUsd: null }), snap({ priceUsd: 0.1 }))).toBeNull();
  });
  it('never says "in an hour"', () => {
    const e = diffSnapshots(snap(), snap({ totalReserveUsd: 100 }));
    expect(`${e?.title} ${e?.body}`).not.toMatch(/hour/);
  });
});
