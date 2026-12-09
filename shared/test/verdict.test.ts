import { describe, expect, it } from 'vitest';
import { CHECK_TITLES, evaluate, isListed, type Check, type CheckId, type XrayReport } from '../src';

const NOW = new Date('2026-12-09T12:00:00Z');
const H = 3600_000;
const D = 24 * H;
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

function baseReport(): XrayReport {
  return {
    address: 'TokenAddr',
    resolvedFrom: 'token',
    fetchedAt: NOW.toISOString(),
    partial: [],
    token: { name: 'Bonk', symbol: 'BONK', imageUrl: null, priceUsd: 0.00002, change24hPct: 1, coingeckoCoinId: null },
    security: {
      mintAuthority: 'no',
      freezeAuthority: 'no',
      isHoneypot: false,
      gtScore: 90,
      gtVerified: false,
      developerHoldingPct: 1,
      top10Pct: 20,
      holdersCount: 5000,
    },
    liquidity: {
      totalReserveUsd: 600_000,
      oldestPoolCreatedAt: ago(90 * D),
      poolCount: 3,
      tx: { h1: { buys: 100, sells: 80 }, h24: { buys: 1000, sells: 900 } },
      topPool: {
        address: 'Pool',
        dex: 'raydium',
        reserveUsd: 500_000,
        createdAt: ago(90 * D),
        lockedLiquidityPct: 95,
        h1: { buys: 100, sells: 80 },
        h24: { buys: 1000, sells: 900 },
      },
    },
    community: { susReports: 0 },
  };
}

function with_(f: (r: XrayReport) => void): XrayReport {
  const r = baseReport();
  f(r);
  return r;
}

/** A report whose oldest pool is young, so the lock check applies. */
const young = (f: (r: XrayReport) => void = () => {}): XrayReport =>
  with_((r) => {
    r.liquidity.topPool!.createdAt = ago(10 * D);
    f(r);
  });

const get = (r: XrayReport, id: CheckId): Check => {
  const c = evaluate(r, NOW).checks.find((x) => x.id === id);
  if (!c) throw new Error(`missing ${id}`);
  return c;
};

const ISSUER = 'The issuer can freeze or create tokens. This is normal for company-issued tokens like USDC.';
const UNKNOWN = "We couldn't check this.";

describe('evaluate: overall', () => {
  it('all green', () => {
    const v = evaluate(baseReport(), NOW);
    expect(v.headline).toBe('No red flags found');
    expect(v.subline).toBe('All 10 checks found nothing worrying');
    expect(v.reds).toBe(0);
    expect(v.yellows).toBe(0);
    expect(v.unknowns).toBe(0);
    expect(v.checks.every((c) => c.status === 'green')).toBe(true);
  });
  it('orders checks and titles as specified', () => {
    const v = evaluate(baseReport(), NOW);
    expect(v.checks.map((c) => [c.id, c.title])).toEqual([
      ['mint', 'Can the creator print more?'],
      ['freeze', 'Can the creator freeze your tokens?'],
      ['honeypot', 'Can you sell it?'],
      ['liquidity', 'Is there real money behind it?'],
      ['age', 'How old is it?'],
      ['holders', 'Do a few wallets own most of it?'],
      ['dev', 'Does the creator hold a lot?'],
      ['selling', 'Are people dumping it?'],
      ['trust', 'GeckoTerminal trust score'],
      ['community', 'Community reports'],
    ]);
  });
  it('CHECK_TITLES lists every possible check in order, before any data', () => {
    expect(CHECK_TITLES).toEqual(evaluate(young(), NOW).checks.map(({ id, title }) => ({ id, title })));
    expect(CHECK_TITLES).toHaveLength(11);
  });
  it('sources', () => {
    const src = Object.fromEntries(evaluate(young(), NOW).checks.map((c) => [c.id, c.source]));
    for (const id of ['mint', 'freeze', 'honeypot', 'holders', 'dev', 'trust']) expect(src[id]).toBe('GeckoTerminal token info');
    for (const id of ['liquidity', 'age', 'selling', 'locked']) expect(src[id]).toBe('GeckoTerminal pools');
    expect(src.community).toBe('GeckoTerminal community');
  });
  it('headlines', () => {
    const three = with_((r) => {
      r.security.mintAuthority = 'yes';
      r.security.freezeAuthority = 'yes';
      r.liquidity.totalReserveUsd = 100;
    });
    expect(evaluate(three, NOW).headline).toBe('3 red flags');
    const one = with_((r) => (r.liquidity.totalReserveUsd = 100));
    expect(evaluate(one, NOW).headline).toBe('1 red flag');
    const two = with_((r) => {
      r.liquidity.totalReserveUsd = 20_000;
      r.community.susReports = 2;
    });
    const v = evaluate(two, NOW);
    expect(v.headline).toBe('2 things to watch');
    expect(v.subline).toBe('2 things to watch');
    const oneY = with_((r) => (r.community.susReports = 1));
    expect(evaluate(oneY, NOW).headline).toBe('1 thing to watch');
  });
  it('tone follows the headline: red, yellow, green, and unknown for "Not enough data"', () => {
    expect(evaluate(with_((r) => (r.liquidity.totalReserveUsd = 100)), NOW)).toMatchObject({ headline: '1 red flag', tone: 'red' });
    // Reds outrank yellows.
    const both = with_((r) => {
      r.liquidity.totalReserveUsd = 100;
      r.community.susReports = 1;
    });
    expect(evaluate(both, NOW)).toMatchObject({ headline: '1 red flag', tone: 'red' });
    expect(evaluate(with_((r) => (r.community.susReports = 1)), NOW)).toMatchObject({ headline: '1 thing to watch', tone: 'yellow' });
    expect(evaluate(baseReport(), NOW)).toMatchObject({ headline: 'No red flags found', tone: 'green' });
    // Some unknowns, but not over half: still green.
    expect(evaluate(with_((r) => (r.security.gtScore = null)), NOW)).toMatchObject({ headline: 'No red flags found', tone: 'green' });
    const sparse = with_((r) => {
      r.security.mintAuthority = null;
      r.security.freezeAuthority = null;
      r.security.isHoneypot = null;
      r.liquidity.totalReserveUsd = null;
      r.liquidity.oldestPoolCreatedAt = null;
      r.security.top10Pct = null;
    });
    expect(evaluate(sparse, NOW)).toMatchObject({ headline: 'Not enough data', tone: 'unknown' });
  });
  it('subline lists reds, yellows and unknowns', () => {
    const r = with_((r) => {
      r.liquidity.totalReserveUsd = 100;
      r.community.susReports = 1;
      r.security.gtScore = null;
      r.security.developerHoldingPct = null;
    });
    expect(evaluate(r, NOW).subline).toBe('1 red flag · 1 thing to watch · 2 we couldn\'t check');
    const u = with_((r) => {
      r.community.susReports = 1;
      r.security.gtScore = null;
    });
    expect(evaluate(u, NOW).subline).toBe("1 thing to watch · 1 we couldn't check");
  });
  it('unknown never counts as green', () => {
    const r = with_((r) => (r.security.gtScore = null));
    const v = evaluate(r, NOW);
    expect(v.unknowns).toBe(1);
    expect(v.headline).toBe('No red flags found');
    expect(v.subline).toBe("1 we couldn't check");
  });
  it('USDC: issuer-style token has no reds', () => {
    const r = with_((r) => {
      r.token.coingeckoCoinId = 'usd-coin';
      r.security = { ...r.security, gtVerified: true, gtScore: 79.2, mintAuthority: 'yes', freezeAuthority: 'yes', top10Pct: 43.57 };
    });
    const v = evaluate(r, NOW);
    expect(v.reds).toBe(0);
    expect(get(r, 'mint').status).toBe('yellow');
    expect(get(r, 'freeze').status).toBe('yellow');
    expect(get(r, 'holders').status).toBe('yellow');
    expect(v.headline).toBe('3 things to watch');
  });
  it('every sentence is plain, short and free of "safe"/"buy"', () => {
    const reports = [
      baseReport(),
      with_((r) => {
        r.security.mintAuthority = 'yes';
        r.security.freezeAuthority = 'yes';
        r.security.isHoneypot = true;
        r.security.gtScore = 10;
        r.security.developerHoldingPct = 99.99;
        r.security.top10Pct = 99.99;
        r.liquidity.totalReserveUsd = 999_999_999_999;
        r.liquidity.oldestPoolCreatedAt = ago(1000);
        r.liquidity.topPool!.lockedLiquidityPct = 0;
        r.liquidity.tx.h1 = { buys: 1_000_000, sells: 9_999_999 };
        r.community.susReports = 12345;
      }),
      with_((r) => {
        r.token.coingeckoCoinId = 'usd-coin';
        r.security.gtVerified = true;
        r.security.mintAuthority = 'yes';
        r.security.freezeAuthority = 'yes';
        r.security.gtScore = 50;
        r.security.top10Pct = 40;
        r.security.developerHoldingPct = 5;
        r.liquidity.totalReserveUsd = 20_000;
        r.liquidity.oldestPoolCreatedAt = ago(3 * D);
        r.liquidity.topPool!.lockedLiquidityPct = 20;
        r.liquidity.tx.h1 = { buys: 40, sells: 50 };
        r.community.susReports = 1;
      }),
      with_((r) => {
        r.security = { ...r.security, mintAuthority: null, freezeAuthority: null, isHoneypot: 'unknown', gtScore: null, developerHoldingPct: null, top10Pct: null };
        r.liquidity.totalReserveUsd = null;
        r.liquidity.oldestPoolCreatedAt = null;
        r.liquidity.topPool = null;
        r.community.susReports = null;
      }),
    ];
    const listed = (f: (r: XrayReport) => void = () => {}) =>
      with_((r) => {
        r.token.coingeckoCoinId = 'usd-coin';
        r.security.gtVerified = true;
        f(r);
      });
    reports.push(
      // listed: capped holders, contextual community copy, old pool (locked omitted)
      listed((r) => {
        r.security.top10Pct = 99.9;
        r.community.susReports = 12345;
        r.liquidity.oldestPoolCreatedAt = ago(400 * D);
      }),
      // listed with a young pool: locked present, extreme counts
      listed((r) => {
        r.security.top10Pct = 64.7;
        r.community.susReports = 1;
        r.liquidity.oldestPoolCreatedAt = ago(2 * D);
        r.liquidity.topPool!.createdAt = ago(2 * D);
        r.liquidity.tx = { h1: { buys: 1, sells: 5_000_000 }, h24: null };
      }),
      // non-listed, young, thin hour so the 24h wording is used, huge community count
      with_((r) => {
        r.liquidity.oldestPoolCreatedAt = ago(1000);
        r.liquidity.topPool!.createdAt = ago(1000);
        r.liquidity.tx = { h1: { buys: 1, sells: 2 }, h24: { buys: 9_999_999, sells: 99_999_999 } };
        r.community.susReports = 999_999;
        r.security.top10Pct = 99.99;
      }),
      // listed with selling pressure capped to yellow
      listed((r) => (r.liquidity.tx = { h1: { buys: 8, sells: 70 }, h24: null })),
      // locked omitted for an old pool
      baseReport(),
    );
    for (const r of reports) {
      const v = evaluate(r, NOW);
      for (const text of [v.headline, v.subline, ...v.checks.flatMap((c) => [c.sentence, c.title, c.value])]) {
        expect(text.length).toBeLessThanOrEqual(120);
        expect(text).not.toMatch(/\b(safe|safely|buy|buying)\b/i);
      }
      for (const c of v.checks) {
        expect(c.sentence.length).toBeGreaterThan(0);
        if (c.status === 'unknown') {
          expect(c.sentence).toBe(UNKNOWN);
          expect(c.value).toBe('—');
        }
      }
    }
  });
});

describe('not enough data', () => {
  it('all unknown', () => {
    const r = with_((r) => {
      r.security = { ...r.security, mintAuthority: null, freezeAuthority: null, isHoneypot: null, gtScore: null, developerHoldingPct: null, top10Pct: null };
      r.liquidity = { ...r.liquidity, totalReserveUsd: null, oldestPoolCreatedAt: null, topPool: null, tx: { h1: null, h24: null } };
      r.community.susReports = null;
    });
    const v = evaluate(r, NOW);
    expect(v.unknowns).toBe(11);
    expect(v.headline).toBe('Not enough data');
    expect(v.subline).toBe("We couldn't check 11 of 11 things.");
  });
  it('6 unknown + 5 green', () => {
    const r = with_((r) => {
      r.liquidity.topPool!.createdAt = null;
      r.security.mintAuthority = null;
      r.security.freezeAuthority = null;
      r.security.isHoneypot = null;
      r.liquidity.totalReserveUsd = null;
      r.liquidity.oldestPoolCreatedAt = null;
      r.security.top10Pct = null;
    });
    const v = evaluate(r, NOW);
    expect([v.unknowns, v.headline, v.subline]).toEqual([6, 'Not enough data', "We couldn't check 6 of 11 things."]);
  });
  it('5 unknown + 6 green keeps the normal headline', () => {
    const r = with_((r) => {
      r.security.mintAuthority = null;
      r.security.freezeAuthority = null;
      r.security.isHoneypot = null;
      r.liquidity.totalReserveUsd = null;
      r.liquidity.oldestPoolCreatedAt = null;
    });
    const v = evaluate(r, NOW);
    expect([v.unknowns, v.headline]).toEqual([5, 'No red flags found']);
  });
  it('7 unknown + 1 yellow keeps the yellow headline', () => {
    const r = with_((r) => {
      r.security.mintAuthority = null;
      r.security.freezeAuthority = null;
      r.security.isHoneypot = null;
      r.liquidity.totalReserveUsd = null;
      r.liquidity.oldestPoolCreatedAt = null;
      r.security.top10Pct = null;
      r.security.developerHoldingPct = null;
      r.community.susReports = 1;
    });
    const v = evaluate(r, NOW);
    expect([v.unknowns, v.yellows, v.headline]).toEqual([7, 1, '1 thing to watch']);
  });
});

describe('bad numbers are never graded', () => {
  const cases: Array<[CheckId, (r: XrayReport, v: number) => void]> = [
    ['liquidity', (r, v) => (r.liquidity.totalReserveUsd = v)],
    ['holders', (r, v) => (r.security.top10Pct = v)],
    ['dev', (r, v) => (r.security.developerHoldingPct = v)],
    ['locked', (r, v) => {
      r.liquidity.topPool!.createdAt = ago(D);
      r.liquidity.topPool!.lockedLiquidityPct = v;
    }],
    ['trust', (r, v) => (r.security.gtScore = v)],
    ['community', (r, v) => (r.community.susReports = v)],
    ['selling', (r, v) => (r.liquidity.tx.h1 = { buys: v, sells: 50 })],
    ['selling', (r, v) => (r.liquidity.tx.h1 = { buys: 50, sells: v })],
  ];
  it.each(cases.flatMap(([id, set]) => [NaN, Infinity, -Infinity, -1].map((v) => [id, set, v] as const)))(
    '%# %s is unknown',
    (id, set, v) => {
      const r = with_((r) => {
        set(r, v);
        // selling falls back to h24 when h1 is thin; make h24 unusable too
        r.liquidity.tx.h24 = null;
      });
      expect(get(r, id)).toMatchObject({ status: 'unknown', sentence: UNKNOWN, value: '—' });
    },
  );
});

describe('copy stays true to the numbers', () => {
  it('selling 150/100 does not claim sales are not ahead', () => {
    const c = get(with_((r) => (r.liquidity.tx.h1 = { buys: 100, sells: 150 })), 'selling');
    expect(c.status).toBe('green');
    expect(c.sentence).toBe('In the last hour there were 150 sells to 100 buys, slightly more sells than buys.');
  });
  it('selling with fewer sells keeps the calm wording', () => {
    const c = get(baseReport(), 'selling');
    expect(c.sentence).toContain('not outpacing');
  });
  it('locked sentences name the main pool and do not overpromise', () => {
    const g = get(young(), 'locked');
    expect(g.sentence).toBe("95.0% of the main pool's liquidity is locked, so that part can't be pulled out for now.");
    const y = get(young((r) => (r.liquidity.topPool!.lockedLiquidityPct = 20)), 'locked');
    expect(y.sentence).toBe("Only 20.0% of the main pool's liquidity is locked; the rest could be pulled out.");
  });
  it('holders sentence carries the exchange/pool caveat at every level', () => {
    for (const n of [20, 40, 72.3]) {
      const c = get(with_((r) => (r.security.top10Pct = n)), 'holders');
      expect(c.sentence).toContain('some may be exchanges or pools, not people');
    }
    expect(get(with_((r) => (r.security.top10Pct = 72.3)), 'holders').sentence).toBe(
      'The top 10 wallets hold 72.3% of the supply; some may be exchanges or pools, not people.',
    );
  });
});

describe('mint / freeze', () => {
  it.each(['some-key', 'yes'])('present authority %s is red', (key) => {
    const r = with_((r) => (r.security.mintAuthority = key));
    expect(get(r, 'mint').status).toBe('red');
    expect(get(r, 'mint').value).toBe('Enabled');
  });
  it("'no' is revoked and green", () => {
    expect(get(baseReport(), 'mint')).toMatchObject({ status: 'green', value: 'Revoked' });
    expect(get(baseReport(), 'freeze')).toMatchObject({ status: 'green', value: 'Revoked' });
  });
  it('issuer rule gives yellow with the exact copy', () => {
    const r = with_((r) => {
      r.security.mintAuthority = 'some-key';
      r.security.freezeAuthority = 'yes';
      r.token.coingeckoCoinId = 'usd-coin';
      r.security.gtVerified = true;
    });
    expect(get(r, 'mint')).toMatchObject({ status: 'yellow', sentence: ISSUER });
    expect(get(r, 'freeze')).toMatchObject({ status: 'yellow', sentence: ISSUER });
  });
  it('issuer rule also accepts a gtScore of 80+', () => {
    const r = with_((r) => {
      r.security.mintAuthority = 'yes';
      r.token.coingeckoCoinId = 'x';
      r.security.gtScore = 80;
    });
    expect(get(r, 'mint').status).toBe('yellow');
  });
  it('coin id but score 79 and unverified stays red', () => {
    const r = with_((r) => {
      r.security.mintAuthority = 'some-key';
      r.token.coingeckoCoinId = 'usd-coin';
      r.security.gtScore = 79;
      r.security.gtVerified = false;
    });
    expect(get(r, 'mint').status).toBe('red');
  });
  it('verified but no coin id stays red', () => {
    const r = with_((r) => {
      r.security.mintAuthority = 'yes';
      r.security.gtVerified = true;
    });
    expect(get(r, 'mint').status).toBe('red');
  });
  it('null is unknown, not green', () => {
    const r = with_((r) => {
      r.security.mintAuthority = null;
      r.security.freezeAuthority = null;
    });
    expect(get(r, 'mint')).toMatchObject({ status: 'unknown', sentence: UNKNOWN, value: '—' });
    expect(get(r, 'freeze').status).toBe('unknown');
    expect(evaluate(r, NOW).unknowns).toBe(2);
  });
  it('empty string is unknown', () => {
    expect(get(with_((r) => (r.security.mintAuthority = '')), 'mint').status).toBe('unknown');
  });
});

describe('honeypot', () => {
  it.each([
    [true, 'red'],
    [false, 'green'],
    ['unknown', 'unknown'],
    [null, 'unknown'],
  ] as const)('%s -> %s', (v, status) => {
    expect(get(with_((r) => (r.security.isHoneypot = v)), 'honeypot').status).toBe(status);
  });
});

describe('liquidity', () => {
  it.each([
    [9_999, 'red'],
    [10_000, 'yellow'],
    [49_999, 'yellow'],
    [50_000, 'green'],
  ] as const)('%d -> %s', (n, status) => {
    expect(get(with_((r) => (r.liquidity.totalReserveUsd = n)), 'liquidity').status).toBe(status);
  });
  it('null is unknown', () => {
    expect(get(with_((r) => (r.liquidity.totalReserveUsd = null)), 'liquidity')).toMatchObject({ status: 'unknown', value: '—' });
  });
  it('includes the number', () => {
    const c = get(with_((r) => (r.liquidity.totalReserveUsd = 6200)), 'liquidity');
    expect(c.sentence).toBe('Only $6,200 is in its trading pools, so a few sellers can crash the price.');
    expect(c.value).toBe('$6,200');
  });
});

describe('age', () => {
  it('23 h red, 6 d yellow, 90 d green', () => {
    expect(get(with_((r) => (r.liquidity.oldestPoolCreatedAt = ago(23 * H))), 'age').status).toBe('red');
    expect(get(with_((r) => (r.liquidity.oldestPoolCreatedAt = ago(24 * H))), 'age').status).toBe('yellow');
    expect(get(with_((r) => (r.liquidity.oldestPoolCreatedAt = ago(6 * D))), 'age').status).toBe('yellow');
    expect(get(with_((r) => (r.liquidity.oldestPoolCreatedAt = ago(7 * D))), 'age').status).toBe('green');
    expect(get(baseReport(), 'age').value).toBe('3 months');
  });
  it('extreme: seconds old is red and readable', () => {
    const c = get(with_((r) => (r.liquidity.oldestPoolCreatedAt = ago(30_000))), 'age');
    expect(c.status).toBe('red');
    expect(c.value).toBe('just now');
  });
  it('null, future or unparsable dates are unknown', () => {
    for (const v of [null, 'garbage', new Date(NOW.getTime() + D).toISOString()]) {
      expect(get(with_((r) => (r.liquidity.oldestPoolCreatedAt = v)), 'age')).toMatchObject({ status: 'unknown', value: '—' });
    }
  });
});

describe('holders / dev', () => {
  it('top10 thresholds', () => {
    const s = (n: number) => get(with_((r) => (r.security.top10Pct = n)), 'holders').status;
    expect([s(51), s(50), s(31), s(30)]).toEqual(['red', 'yellow', 'yellow', 'green']);
    expect(get(with_((r) => (r.security.top10Pct = 43.572)), 'holders').value).toBe('43.6%');
    expect(get(with_((r) => (r.security.top10Pct = null)), 'holders').status).toBe('unknown');
  });
  it('dev thresholds', () => {
    const s = (n: number) => get(with_((r) => (r.security.developerHoldingPct = n)), 'dev').status;
    expect([s(10.1), s(10), s(3.1), s(3)]).toEqual(['red', 'yellow', 'yellow', 'green']);
    expect(get(with_((r) => (r.security.developerHoldingPct = null)), 'dev').status).toBe('unknown');
  });
});

describe('selling', () => {
  const sell = (h1: { buys: number; sells: number } | null, h24: { buys: number; sells: number } | null) =>
    get(with_((r) => {
      r.liquidity.tx.h1 = h1;
      r.liquidity.tx.h24 = h24;
    }), 'selling');
  it('h1 301/100 is red', () => {
    expect(sell({ buys: 100, sells: 301 }, null)).toMatchObject({ status: 'red', value: '3.0× more sells' });
  });
  it('ratio boundaries', () => {
    expect(sell({ buys: 100, sells: 300 }, null).status).toBe('yellow');
    expect(sell({ buys: 100, sells: 151 }, null).status).toBe('yellow');
    expect(sell({ buys: 100, sells: 150 }, null).status).toBe('green');
  });
  it('falls back to h24 when h1 has under 20 trades', () => {
    const c = sell({ buys: 5, sells: 10 }, { buys: 100, sells: 400 });
    expect(c.status).toBe('red');
    expect(c.sentence).toContain('24 hours');
  });
  it('uses h1 at exactly 20 trades', () => {
    expect(sell({ buys: 10, sells: 10 }, { buys: 100, sells: 900 }).status).toBe('green');
  });
  it('thin h1 with no h24 is unknown', () => {
    expect(sell({ buys: 5, sells: 10 }, null).status).toBe('unknown');
  });
  it('null h1 uses h24', () => {
    expect(sell(null, { buys: 100, sells: 400 }).status).toBe('red');
  });
  it('empty window or no pool is unknown', () => {
    expect(sell({ buys: 0, sells: 0 }, { buys: 0, sells: 0 })).toMatchObject({ status: 'unknown', value: '—' });
    expect(get(with_((r) => (r.liquidity.tx = { h1: null, h24: null })), 'selling').status).toBe('unknown');
  });
  it('zero buys does not divide by zero', () => {
    expect(sell({ buys: 0, sells: 25 }, null).status).toBe('red');
  });
  it('shows counts when sells do not exceed buys', () => {
    expect(sell({ buys: 80, sells: 50 }, null).value).toBe('50 sells / 80 buys');
  });
});

describe('locked / trust / community', () => {
  it('locked', () => {
    const s = (n: number | null) => get(young((r) => (r.liquidity.topPool!.lockedLiquidityPct = n)), 'locked');
    expect(s(49.9).status).toBe('yellow');
    expect(s(50).status).toBe('green');
    expect(s(null)).toMatchObject({ status: 'unknown', value: '—' });
    expect(get(young((r) => (r.liquidity.topPool = null)), 'locked').status).toBe('unknown');
    expect(s(95).value).toBe('95.0%');
  });
  it('trust', () => {
    const s = (n: number | null) => get(with_((r) => (r.security.gtScore = n)), 'trust');
    expect([s(29).status, s(30).status, s(59).status, s(60).status]).toEqual(['red', 'yellow', 'yellow', 'green']);
    expect(s(56).value).toBe('56 / 100');
    expect(s(null).status).toBe('unknown');
  });
  it('community', () => {
    const s = (n: number | null) => get(with_((r) => (r.community.susReports = n)), 'community');
    expect(s(0)).toMatchObject({ status: 'green', value: '0 reports' });
    expect(s(1)).toMatchObject({ status: 'yellow', value: '1 report', sentence: '1 person reported its main pool as suspicious on GeckoTerminal.' });
    expect(s(2)).toMatchObject({ status: 'yellow', value: '2 reports', sentence: '2 people reported its main pool as suspicious on GeckoTerminal.' });
    expect(s(null).status).toBe('unknown');
  });
});

describe('R42: lock check only for young or unknown-age pools', () => {
  const ids = (r: XrayReport) => evaluate(r, NOW).checks.map((c) => c.id);
  it('omits locked for a 6 month old pool and uses the real length everywhere', () => {
    const r = with_((r) => (r.liquidity.topPool!.createdAt = ago(180 * D)));
    const v = evaluate(r, NOW);
    expect(ids(r)).not.toContain('locked');
    expect(v.checks).toHaveLength(10);
    expect(v.subline).toBe('All 10 checks found nothing worrying');
  });
  it('includes locked for a 10 day old pool and for an unknown age', () => {
    expect(ids(with_((r) => (r.liquidity.topPool!.createdAt = ago(10 * D))))).toContain('locked');
    expect(ids(with_((r) => (r.liquidity.topPool!.createdAt = null)))).toContain('locked');
  });
  it('R50: an old oldest pool cannot hide a young top pool; an old top pool omits the check', () => {
    const youngTop = with_((r) => {
      r.liquidity.oldestPoolCreatedAt = ago(400 * D);
      r.liquidity.topPool!.createdAt = ago(2 * D);
    });
    expect(ids(youngTop)).toContain('locked');
    const oldTop = with_((r) => {
      r.liquidity.oldestPoolCreatedAt = ago(400 * D);
      r.liquidity.topPool!.createdAt = ago(100 * D);
    });
    expect(ids(oldTop)).not.toContain('locked');
  });
  it('the 30 day boundary: 29 days in, 30 days out', () => {
    expect(ids(with_((r) => (r.liquidity.topPool!.createdAt = ago(29 * D))))).toContain('locked');
    expect(ids(with_((r) => (r.liquidity.topPool!.createdAt = ago(30 * D))))).not.toContain('locked');
  });
  it('"Not enough data" counts against the real length', () => {
    const r = with_((r) => {
      r.security.mintAuthority = null;
      r.security.freezeAuthority = null;
      r.security.isHoneypot = null;
      r.liquidity.totalReserveUsd = null;
      r.security.top10Pct = null;
      r.liquidity.topPool!.createdAt = ago(90 * D);
    });
    const v = evaluate(r, NOW);
    expect([v.checks.length, v.unknowns, v.headline, v.subline]).toEqual([10, 5, 'No red flags found', "5 we couldn't check"]);
    r.security.developerHoldingPct = null;
    expect(evaluate(r, NOW)).toMatchObject({ headline: 'Not enough data', subline: "We couldn't check 6 of 10 things." });
  });
});

describe('R43: listed tokens', () => {
  const listed = (f: (r: XrayReport) => void = () => {}) =>
    with_((r) => {
      r.token.coingeckoCoinId = 'jupiter';
      r.security.gtVerified = true;
      f(r);
    });
  it('isListed matches the issuer predicate', () => {
    expect(isListed(listed())).toBe(true);
    expect(isListed(with_((r) => ((r.token.coingeckoCoinId = 'x'), (r.security.gtScore = 80))))).toBe(true);
    expect(isListed(with_((r) => (r.security.gtVerified = true)))).toBe(false);
    expect(isListed(baseReport())).toBe(false);
  });
  it('top10 64.7 is yellow with the listed sentence for a listed token, red otherwise', () => {
    const c = get(listed((r) => (r.security.top10Pct = 64.7)), 'holders');
    expect(c).toMatchObject({
      status: 'yellow',
      sentence: 'The top 10 wallets hold 64.7%. For a listed token these are often exchanges and treasuries.',
    });
    expect(get(with_((r) => (r.security.top10Pct = 64.7)), 'holders').status).toBe('red');
  });
  it('listed holders below the red line keep the normal rule', () => {
    expect(get(listed((r) => (r.security.top10Pct = 20)), 'holders').status).toBe('green');
  });
  it('listed with 11 reports is green with context; non-listed with 1 is yellow', () => {
    expect(get(listed((r) => (r.community.susReports = 11)), 'community')).toMatchObject({
      status: 'green',
      sentence: '11 people reported its main pool. Reports are common on widely traded tokens.',
    });
    expect(get(with_((r) => (r.community.susReports = 1)), 'community').status).toBe('yellow');
  });
  it('listed with 0 reports stays green', () => {
    expect(get(listed(), 'community').status).toBe('green');
  });
});

describe('R44: selling from summed base-pool windows', () => {
  const sell = (tx: XrayReport['liquidity']['tx']) => get(with_((r) => (r.liquidity.tx = tx)), 'selling');
  it('h1 420 buys / 231 sells is green', () => {
    expect(sell({ h1: { buys: 420, sells: 231 }, h24: null }).status).toBe('green');
  });
  it('thin h1 uses h24', () => {
    const c = sell({ h1: { buys: 3, sells: 4 }, h24: { buys: 100, sells: 400 } });
    expect(c.status).toBe('red');
    expect(c.sentence).toContain('24 hours');
  });
  it('tx entirely null is unknown even when the top pool has windows', () => {
    expect(sell({ h1: null, h24: null })).toMatchObject({ status: 'unknown', value: '—' });
  });
});

describe('R54: listed selling red is capped to yellow', () => {
  const tx = { h1: { buys: 8, sells: 70 }, h24: null };
  it('listed + 8.8x is yellow with the swing sentence', () => {
    const r = with_((r) => {
      r.token.coingeckoCoinId = 'jito-staked-sol';
      r.security.gtVerified = true;
      r.liquidity.tx = tx;
    });
    expect(get(r, 'selling')).toMatchObject({
      status: 'yellow',
      sentence: 'In the last hour there were 70 sells to 8 buys. Listed tokens often see swings like this.',
      value: '8.8× more sells',
    });
  });
  it('non-listed + 8.8x stays red', () => {
    expect(get(with_((r) => (r.liquidity.tx = tx)), 'selling')).toMatchObject({ status: 'red' });
  });
  it('listed with a milder ratio keeps the normal wording', () => {
    const r = with_((r) => {
      r.token.coingeckoCoinId = 'x';
      r.security.gtVerified = true;
      r.liquidity.tx = { h1: { buys: 100, sells: 200 }, h24: null };
    });
    expect(get(r, 'selling').sentence).toContain('outpacing');
  });
});

describe('R46: age copy', () => {
  it('names the oldest active trading pool', () => {
    const at = (ms: number) => get(with_((r) => (r.liquidity.oldestPoolCreatedAt = ago(ms))), 'age').sentence;
    expect(at(3 * 60_000)).toBe('Its oldest active trading pool opened 3 minutes ago, and brand-new tokens are the riskiest.');
    expect(at(3 * D)).toBe('Its oldest active trading pool opened 3 days ago, so it has little track record.');
    expect(at(215 * D)).toBe('Its oldest active trading pool opened 7 months ago.');
    expect(at(10_000)).toBe('Its oldest active trading pool opened just now, and brand-new tokens are the riskiest.');
  });
});

describe('calibration on realistic tokens', () => {
  it('USDC reads as 3 things to watch, yellow, with no lock check', () => {
    const r = with_((r) => {
      r.token = { ...r.token, name: 'USD Coin', symbol: 'USDC', coingeckoCoinId: 'usd-coin' };
      r.security = { ...r.security, mintAuthority: 'yes', freezeAuthority: 'yes', gtVerified: true, gtScore: 79.2, top10Pct: 42.7, developerHoldingPct: 0 };
      r.liquidity.totalReserveUsd = 297_841_442;
      r.liquidity.oldestPoolCreatedAt = ago(215 * D);
      r.liquidity.topPool!.lockedLiquidityPct = 0;
      r.liquidity.tx = { h1: { buys: 4000, sells: 3900 }, h24: { buys: 90_000, sells: 88_000 } };
      r.community.susReports = 13;
    });
    const v = evaluate(r, NOW);
    expect(v).toMatchObject({ headline: '3 things to watch', tone: 'yellow', reds: 0, yellows: 3 });
    expect(v.checks.map((c) => c.id)).not.toContain('locked');
  });
  it('a fresh pump token still gets at least 2 red flags', () => {
    const r = with_((r) => {
      r.security = { ...r.security, gtVerified: false, gtScore: 20, top10Pct: 38 };
      r.liquidity.totalReserveUsd = 3072;
      r.liquidity.oldestPoolCreatedAt = ago(3 * 60_000);
      r.liquidity.topPool!.lockedLiquidityPct = 0;
      r.community.susReports = 1;
    });
    const v = evaluate(r, NOW);
    expect(v.reds).toBeGreaterThanOrEqual(2);
    expect(v.tone).toBe('red');
  });
});
