import { describe, expect, it } from 'vitest';
import { CHECK_TITLES, countsEveryRedFlag, evaluate, headlineFor, isListed, type Check, type CheckId, type TxWindow, type XrayReport } from '../src';

const NOW = new Date('2026-12-09T12:00:00Z');
const H = 3600_000;
const D = 24 * H;
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

/** A window where every trade is its own wallet. */
const w = (buys: number, sells: number) => ({ buys, sells, buyers: buys, sellers: sells });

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
      tx: { h1: w(100, 80), h24: w(1000, 900) },
      topPool: {
        address: 'Pool',
        dex: 'raydium',
        reserveUsd: 500_000,
        createdAt: ago(90 * D),
        lockedLiquidityPct: 95,
        h1: w(100, 80),
        h24: w(1000, 900),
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

/** A report whose top pool is young, so the lock check applies. */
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

describe('headlineFor', () => {
  it('words each tone with its count', () => {
    expect(headlineFor({ tone: 'red', reds: 1, yellows: 4 })).toBe('1 red flag');
    expect(headlineFor({ tone: 'red', reds: 3, yellows: 0 })).toBe('3 red flags');
    expect(headlineFor({ tone: 'yellow', reds: 0, yellows: 1 })).toBe('1 thing to watch');
    expect(headlineFor({ tone: 'yellow', reds: 0, yellows: 2 })).toBe('2 things to watch');
    expect(headlineFor({ tone: 'green', reds: 0, yellows: 0 })).toBe('No red flags found');
    expect(headlineFor({ tone: 'unknown', reds: 0, yellows: 0 })).toBe('Not enough data');
  });
  it("is exactly evaluate()'s headline for its tone and counts", () => {
    const reports = [
      baseReport(),
      with_((r) => (r.liquidity.totalReserveUsd = 100)),
      with_((r) => {
        r.liquidity.totalReserveUsd = 100;
        r.community.susReports = 1;
      }),
      with_((r) => (r.community.susReports = 1)),
      with_((r) => {
        r.security.mintAuthority = null;
        r.security.freezeAuthority = null;
        r.security.isHoneypot = null;
        r.liquidity.totalReserveUsd = null;
        r.liquidity.oldestPoolCreatedAt = null;
        r.security.top10Pct = null;
      }),
    ];
    const verdicts = reports.map((r) => evaluate(r, NOW));
    expect(verdicts.map((v) => v.tone)).toEqual(['green', 'red', 'red', 'yellow', 'unknown']);
    for (const v of verdicts) expect(headlineFor(v)).toBe(v.headline);
  });
});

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
        r.liquidity.tx.h1 = w(1_000_000, 9_999_999);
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
        r.liquidity.tx.h1 = w(40, 50);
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
      // listed: holders past the ceiling, reports past the green limit, old top pool (locked omitted)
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
        r.liquidity.tx = { h1: w(1, 5_000_000), h24: null };
      }),
      // non-listed, young, thin hour so the 24h wording is used, huge community count
      with_((r) => {
        r.liquidity.oldestPoolCreatedAt = ago(1000);
        r.liquidity.topPool!.createdAt = ago(1000);
        r.liquidity.tx = { h1: w(1, 2), h24: w(9_999_999, 99_999_999) };
        r.community.susReports = 999_999;
        r.security.top10Pct = 99.99;
      }),
      // listed with selling pressure capped to yellow
      listed((r) => (r.liquidity.tx = { h1: w(8, 70), h24: null })),
      // listed just under the community limit, with huge wash counts
      listed((r) => {
        r.community.susReports = 24;
        r.liquidity.tx = { h1: { buys: 99_999_999, buyers: 1, sells: 5, sellers: 12345 }, h24: null };
      }),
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
    ['selling', (r, v) => (r.liquidity.tx.h1 = w(v, 50))],
    ['selling', (r, v) => (r.liquidity.tx.h1 = w(50, v))],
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
    const c = get(with_((r) => (r.liquidity.tx.h1 = w(100, 150))), 'selling');
    expect(c.status).toBe('green');
    expect(c.sentence).toBe('In the last hour, 150 wallets sold and 100 bought, slightly more sellers than buyers.');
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

  it('M6: a clean test reads "No block found", never a promise that you can sell', () => {
    const clean = get(with_((r) => (r.security.isHoneypot = false)), 'honeypot');
    expect(clean.value).toBe('No block found');
    expect(clean.sentence).toBe('Tests found nothing stopping people from selling this token.');
    expect(get(with_((r) => (r.security.isHoneypot = true)), 'honeypot').value).toBe('Blocked');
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
  const sell = (h1: TxWindow | null, h24: TxWindow | null) =>
    get(with_((r) => {
      r.liquidity.tx.h1 = h1;
      r.liquidity.tx.h24 = h24;
    }), 'selling');
  it('h1 301/100 is red', () => {
    expect(sell(w(100, 301), null)).toMatchObject({ status: 'red', value: '301 sellers / 100 buyers' });
  });
  it('ratio boundaries', () => {
    expect(sell(w(100, 300), null).status).toBe('yellow');
    expect(sell(w(100, 151), null).status).toBe('yellow');
    expect(sell(w(100, 150), null).status).toBe('green');
  });
  it('falls back to h24 when h1 has under 20 trades', () => {
    const c = sell(w(5, 10), w(100, 400));
    expect(c.status).toBe('red');
    expect(c.sentence).toContain('24 hours');
  });
  it('uses h1 at exactly 20 trades', () => {
    expect(sell(w(10, 10), w(100, 900)).status).toBe('green');
  });
  it('thin h1 with no h24 is unknown', () => {
    expect(sell(w(5, 10), null).status).toBe('unknown');
  });
  it('null h1 uses h24', () => {
    expect(sell(null, w(100, 400)).status).toBe('red');
  });
  it('empty window or no pool is unknown', () => {
    expect(sell(w(0, 0), w(0, 0))).toMatchObject({ status: 'unknown', value: '—' });
    expect(get(with_((r) => (r.liquidity.tx = { h1: null, h24: null })), 'selling').status).toBe('unknown');
  });
  it('zero buys does not divide by zero', () => {
    expect(sell(w(0, 25), null).status).toBe('red');
  });
  it('shows counts when sells do not exceed buys', () => {
    expect(sell(w(80, 50), null).value).toBe('50 sellers / 80 buyers');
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
    expect(s(1)).toMatchObject({ status: 'yellow', value: '1 report', sentence: '1 person reported one of its trading pools as suspicious on GeckoTerminal.' });
    expect(s(2)).toMatchObject({ status: 'yellow', value: '2 reports', sentence: '2 people reported one of its trading pools as suspicious on GeckoTerminal.' });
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
      sentence: 'The top 10 wallets hold 64.7%. For a token listed on CoinGecko these are often exchanges and treasuries.',
    });
    expect(get(with_((r) => (r.security.top10Pct = 64.7)), 'holders').status).toBe('red');
  });
  it('listed holders below the red line keep the normal rule', () => {
    expect(get(listed((r) => (r.security.top10Pct = 20)), 'holders').status).toBe('green');
  });
  it('listed with 11 reports is green with context; non-listed with 1 is yellow', () => {
    expect(get(listed((r) => (r.community.susReports = 11)), 'community')).toMatchObject({
      status: 'green',
      sentence: '11 people reported one of its trading pools as suspicious on GeckoTerminal. This is common for listed tokens.',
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
    expect(sell({ h1: w(420, 231), h24: null }).status).toBe('green');
  });
  it('thin h1 uses h24', () => {
    const c = sell({ h1: w(3, 4), h24: w(100, 400) });
    expect(c.status).toBe('red');
    expect(c.sentence).toContain('24 hours');
  });
  it('tx entirely null is unknown even when the top pool has windows', () => {
    expect(sell({ h1: null, h24: null })).toMatchObject({ status: 'unknown', value: '—' });
  });
});

describe('R54/R59: listed selling cap is bounded', () => {
  const listedTx = (tx: XrayReport['liquidity']['tx']) =>
    get(
      with_((r) => {
        r.token.coingeckoCoinId = 'jito-staked-sol';
        r.security.gtVerified = true;
        r.liquidity.tx = tx;
      }),
      'selling',
    );
  it('listed + 8.8x is yellow with the CoinGecko sentence', () => {
    expect(listedTx({ h1: w(8, 70), h24: null })).toMatchObject({
      status: 'yellow',
      sentence: 'In the last hour, 70 wallets sold and 8 bought. Tokens listed on CoinGecko often see this.',
      value: '70 sellers / 8 buyers',
    });
  });
  it('the ceiling: exactly 10x stays capped, 10.1x is red', () => {
    expect(listedTx({ h1: w(10, 100), h24: null }).status).toBe('yellow');
    const over = listedTx({ h1: w(10, 101), h24: null });
    expect(over.status).toBe('red');
    expect(over.sentence).toBe('In the last hour, 101 wallets sold and 10 bought, so people are dumping it.');
  });
  it('non-listed + 8.8x stays red', () => {
    expect(get(with_((r) => (r.liquidity.tx = { h1: w(8, 70), h24: null })), 'selling')).toMatchObject({ status: 'red' });
  });
  it('listed with a milder ratio keeps the normal wording', () => {
    const r = with_((r) => {
      r.token.coingeckoCoinId = 'x';
      r.security.gtVerified = true;
      r.liquidity.tx = { h1: w(100, 200), h24: null };
    });
    expect(get(r, 'selling').sentence).toContain('outpacing');
  });
});

describe('R58: selling is graded on unique wallets', () => {
  it('wash buys (many trades, few wallets) do not offset sellers', () => {
    const c = get(with_((r) => (r.liquidity.tx = { h1: { buys: 1000, buyers: 5, sells: 60, sellers: 50 }, h24: null })), 'selling');
    expect(c.status).toBe('red');
    expect(c.value).toBe('50 sellers / 5 buyers');
  });
  it('the activity floor is wallets: thin h1 wallets fall back to h24', () => {
    const c = get(
      with_((r) => (r.liquidity.tx = { h1: { buys: 500, buyers: 3, sells: 500, sellers: 4 }, h24: w(100, 400) })),
      'selling',
    );
    expect(c.sentence).toContain('24 hours');
  });
  it('grammar: one wallet', () => {
    const c = get(with_((r) => (r.liquidity.tx = { h1: null, h24: w(30, 1) })), 'selling');
    expect(c.sentence).toBe('In the last 24 hours, 1 wallet sold and 30 bought, so sales are not outpacing purchases.');
    expect(c.value).toBe('1 seller / 30 buyers');
  });
});

describe('R59: other listed caps are bounded', () => {
  const listed = (f: (r: XrayReport) => void) =>
    with_((r) => {
      r.token.coingeckoCoinId = 'jupiter';
      r.security.gtVerified = true;
      f(r);
    });
  it('holders: exactly 90 stays capped at yellow, 90.1 is red', () => {
    expect(get(listed((r) => (r.security.top10Pct = 90)), 'holders').status).toBe('yellow');
    const over = get(listed((r) => (r.security.top10Pct = 90.1)), 'holders');
    expect(over.status).toBe('red');
    expect(over.sentence).toContain('some may be exchanges or pools');
  });
  it('community: 24 reports stay green for a listed token, 25 is yellow', () => {
    expect(get(listed((r) => (r.community.susReports = 24)), 'community').status).toBe('green');
    expect(get(listed((r) => (r.community.susReports = 25)), 'community')).toMatchObject({
      status: 'yellow',
      sentence: '25 people reported one of its trading pools as suspicious on GeckoTerminal.',
    });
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
      r.liquidity.tx = { h1: w(4000, 3900), h24: w(90_000, 88_000) };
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
      r.liquidity.topPool!.createdAt = ago(3 * 60_000);
      r.liquidity.topPool!.lockedLiquidityPct = 0;
      r.community.susReports = 1;
    });
    const v = evaluate(r, NOW);
    expect(v.checks.map((c) => c.id)).toContain('locked');
    expect(v.reds).toBeGreaterThanOrEqual(2);
    expect(v.tone).toBe('red');
  });
});

describe('countsEveryRedFlag (I1, R102: which partial reports can still count every red flag)', () => {
  it('is false when the token info or the pools call failed, since checks that can be red are unknown then', () => {
    for (const partial of [['info'], ['pools'], ['info', 'pools'], ['pools', 'price'], ['token', 'info']]) {
      expect(countsEveryRedFlag({ partial }), partial.join('+')).toBe(false);
    }
  });

  it('is true for a full report, or one missing only the pool detail (lock check, never red) or the name', () => {
    for (const partial of [[], ['pool'], ['token'], ['pool', 'token']]) {
      expect(countsEveryRedFlag({ partial }), partial.join('+') || 'full').toBe(true);
    }
  });
});
