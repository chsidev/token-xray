import { describe, expect, it } from 'vitest';
import { extractCandidates, isSolanaAddress } from '../src';

const MINT = '7xKpR2mVd8YwqN3sLf6TzHc4JbG1aEu5oXy9QmW';
const MINT2 = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const POOL = '58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2';

describe('isSolanaAddress', () => {
  it('accepts base58 strings of 32-44 chars', () => {
    expect(isSolanaAddress(MINT)).toBe(true);
    expect(isSolanaAddress(MINT2)).toBe(true);
  });
  it('rejects wrong length and non-base58 characters', () => {
    expect(isSolanaAddress('abc')).toBe(false);
    expect(isSolanaAddress('0'.repeat(40))).toBe(false);
    expect(isSolanaAddress(`${MINT}${MINT}`)).toBe(false);
  });
});

describe('extractCandidates', () => {
  it('parses a bare address', () => {
    expect(extractCandidates(MINT)).toEqual([{ address: MINT, hint: 'unknown', source: 'raw' }]);
  });

  it('parses a solana: URI and ignores its query', () => {
    expect(extractCandidates(`solana:${MINT2}?amount=1`)).toEqual([
      { address: MINT2, hint: 'unknown', source: 'solana-uri' },
    ]);
  });

  it('parses a solana: URI without a query', () => {
    expect(extractCandidates(`solana:${MINT2}`)).toEqual([
      { address: MINT2, hint: 'unknown', source: 'solana-uri' },
    ]);
  });

  it.each([
    [`https://dexscreener.com/solana/${POOL}`, 'pool'],
    [`https://www.geckoterminal.com/solana/pools/${POOL}`, 'pool'],
    [`https://pump.fun/coin/${MINT}?ref=abc`, 'token'],
    [`https://birdeye.so/token/${MINT}?chain=solana`, 'token'],
    [`https://solscan.io/token/${MINT}`, 'token'],
    [`https://jup.ag/swap/SOL-${MINT}`, 'token'],
    [`https://jup.ag/swap/${MINT}-USDC`, 'token'],
    [`https://www.dexscreener.com/solana/${POOL}#chart`, 'pool'],
  ])('parses URL %s as %s', (url, hint) => {
    const out = extractCandidates(url);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ hint, source: 'url' });
  });

  it('matches hosts case-insensitively', () => {
    expect(extractCandidates(`HTTPS://WWW.PUMP.FUN/coin/${MINT}`)).toEqual([
      { address: MINT, hint: 'token', source: 'url' },
    ]);
  });

  it('strips trailing punctuation and keeps order', () => {
    expect(extractCandidates(`Look at ${MINT}!! also ${MINT2}.`)).toEqual([
      { address: MINT, hint: 'unknown', source: 'raw' },
      { address: MINT2, hint: 'unknown', source: 'raw' },
    ]);
  });

  it('strips trailing punctuation after a URL', () => {
    expect(extractCandidates(`(see https://solscan.io/token/${MINT}).`)).toEqual([
      { address: MINT, hint: 'token', source: 'url' },
    ]);
  });

  it('de-duplicates, keeping the URL hint when a mint is both URL and bare text', () => {
    expect(extractCandidates(`${MINT} https://pump.fun/coin/${MINT}`)).toEqual([
      { address: MINT, hint: 'token', source: 'url' },
    ]);
  });

  it('returns at most 5 candidates', () => {
    const many = Array.from({ length: 8 }, (_, i) => `${'A'.repeat(40)}${i + 1}${'B'.repeat(3)}`);
    const out = extractCandidates(many.join(' '));
    expect(out).toHaveLength(5);
    expect(out.map((c) => c.address)).toEqual(many.slice(0, 5));
  });

  it('ignores paths on unrecognised hosts but still finds bare tokens', () => {
    expect(extractCandidates(`https://example.com/token/${MINT}`)).toEqual([
      { address: MINT, hint: 'unknown', source: 'raw' },
    ]);
  });

  it.each(['hello world', '', `${'0OIl'.repeat(10)}`])('returns [] for %j', (input) => {
    expect(extractCandidates(input)).toEqual([]);
  });
});
