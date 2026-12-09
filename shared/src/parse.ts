import type { Candidate } from './types';

const MAX_CANDIDATES = 5;
const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const URL_RE = /https?:\/\/[^\s<>"'`[\]()]+/gi;
const SOLANA_URI_RE = /(?<![\w])solana:([^\s?#<>"'`[\]()]+)/gi;
// Any non-base58 character delimits an address; a base58 run longer than 44 yields nothing.
const ADDRESS_RUN_RE = /(?<![1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{32,44}(?![1-9A-HJ-NP-Za-km-z])/g;

export function isSolanaAddress(s: string): boolean {
  return ADDRESS_RE.test(s);
}

function findAddresses(text: string): string[] {
  return text.match(ADDRESS_RUN_RE) ?? [];
}

type Hint = Candidate['hint'];

/** Per-host rule: given the URL path segments, return the address and what it identifies. */
type HostRule = (segments: string[]) => { address: string; hint: Hint } | null;

function segmentAfter(segments: string[], prefix: string[]): string | null {
  const matches = prefix.every((p, i) => segments[i]?.toLowerCase() === p);
  return matches ? (segments[prefix.length] ?? null) : null;
}

function rule(prefix: string[], hint: Hint): HostRule {
  return (segments) => {
    const address = findAddresses(segmentAfter(segments, prefix) ?? '')[0];
    return address ? { address, hint } : null;
  };
}

const jupiterSwap: HostRule = (segments) => {
  // Symbols such as SOL / USDC are too short to match as addresses.
  const address = findAddresses(segmentAfter(segments, ['swap']) ?? '')[0];
  return address ? { address, hint: 'token' } : null;
};

const HOST_RULES: Record<string, HostRule> = {
  'dexscreener.com': rule(['solana'], 'pool'),
  'geckoterminal.com': rule(['solana', 'pools'], 'pool'),
  'pump.fun': rule(['coin'], 'token'),
  'birdeye.so': rule(['token'], 'token'),
  'solscan.io': rule(['token'], 'token'),
  'jup.ag': jupiterSwap,
};

function fromUrl(rawUrl: string): Candidate | null {
  const match = /^https?:\/\/([^/?#]+)([^?#]*)/i.exec(rawUrl);
  if (!match) return null;
  const host = (match[1] ?? '')
    .toLowerCase()
    .replace(/:\d+$/, '')
    .replace(/^www\./, '');
  const segments = (match[2] ?? '').split('/').filter(Boolean);
  const found = HOST_RULES[host]?.(segments);
  return found ? { ...found, source: 'url' } : null;
}

function urlCandidates(input: string): Candidate[] {
  return [...input.matchAll(URL_RE)].flatMap((m) => fromUrl(m[0]) ?? []);
}

function solanaUriCandidates(input: string): Candidate[] {
  return [...input.matchAll(SOLANA_URI_RE)].flatMap((m) => {
    const address = findAddresses(m[1] ?? '')[0];
    return address ? [{ address, hint: 'unknown', source: 'solana-uri' } satisfies Candidate] : [];
  });
}

function bareCandidates(input: string): Candidate[] {
  return findAddresses(input).map((address) => ({ address, hint: 'unknown', source: 'raw' }));
}

/**
 * Finds Solana addresses in free text. Precedence: recognised URLs, then `solana:` URIs,
 * then bare tokens. De-duplicated by address (first occurrence wins), at most 5.
 */
export function extractCandidates(input: string): Candidate[] {
  const seen = new Set<string>();
  const out: Candidate[] = [];
  for (const c of [...urlCandidates(input), ...solanaUriCandidates(input), ...bareCandidates(input)]) {
    if (seen.has(c.address)) continue;
    seen.add(c.address);
    out.push(c);
    if (out.length === MAX_CANDIDATES) break;
  }
  return out;
}
