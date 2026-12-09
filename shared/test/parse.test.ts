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

  it.each([
    ['bold', `**${MINT}**`],
    ['italic underscores', `_${MINT}_`],
    ['curly quotes', `‘${MINT}’`],
    ['emoji', `${MINT}\u{1F680}`],
    ['label with equals', `CA=${MINT}`],
    ['dollar prefix', `$${MINT}`],
  ])('finds an address wrapped in %s', (_name, text) => {
    expect(extractCandidates(text)).toEqual([{ address: MINT, hint: 'unknown', source: 'raw' }]);
  });

  it('keeps the URL hint when decoration touches the URL path', () => {
    expect(extractCandidates(`**https://pump.fun/coin/${MINT}**\u{1F680}`)).toEqual([
      { address: MINT, hint: 'token', source: 'url' },
    ]);
  });

  it('yields nothing for a base58 run longer than 44 characters', () => {
    expect(extractCandidates('A'.repeat(45))).toEqual([]);
    expect(extractCandidates(`${MINT}${MINT2}`)).toEqual([]);
  });

  it('keeps the pool hint for a markdown link whose text is the URL', () => {
    const url = `https://dexscreener.com/solana/${POOL}`;
    expect(extractCandidates(`[${url}](${url})`)).toEqual([
      { address: POOL, hint: 'pool', source: 'url' },
    ]);
  });

  it('orders a noisy message: URLs, then solana: URIs, then bare tokens', () => {
    const msg = `gm! bare ${MINT2}, then solana:${POOL}?amount=1 and https://pump.fun/coin/${MINT}?ref=abc. Also ${'1'.repeat(32)}!!`;
    expect(extractCandidates(msg)).toEqual([
      { address: MINT, hint: 'token', source: 'url' },
      { address: POOL, hint: 'unknown', source: 'solana-uri' },
      { address: MINT2, hint: 'unknown', source: 'raw' },
      { address: '1'.repeat(32), hint: 'unknown', source: 'raw' },
    ]);
  });

  it.each(['hello world', '',`${'0OIl'.repeat(10)}`])('returns [] for %j', (input) => {
    expect(extractCandidates(input)).toEqual([]);
  });
});
