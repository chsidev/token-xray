import type { Candidate } from './types';

const MAX_CANDIDATES = 5;
const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const URL_RE = /https?:\/\/[^\s<>"'`]+/gi;
const SOLANA_URI_RE = /(?<![\w])solana:([^\s?#<>"'`]+)/gi;
const TRAILING_PUNCTUATION_RE = /[.,!?;:)\]}'"]+$/;
const BARE_TOKEN_SEPARATOR_RE = /[\s,.;:!?()[\]{}<>"'`|\\/]+/;

export function isSolanaAddress(s: string): boolean {
  return ADDRESS_RE.test(s);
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
    const address = segmentAfter(segments, prefix);
    return address && isSolanaAddress(address) ? { address, hint } : null;
  };
}

const jupiterSwap: HostRule = (segments) => {
  const pair = segmentAfter(segments, ['swap']);
  const address = pair?.split('-').find(isSolanaAddress); // skips symbols such as SOL / USDC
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

function stripTrailingPunctuation(s: string): string {
  return s.replace(TRAILING_PUNCTUATION_RE, '');
}

function fromUrl(rawUrl: string): Candidate | null {
  const match = /^https?:\/\/([^/?#]+)([^?#]*)/i.exec(stripTrailingPunctuation(rawUrl));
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
    const address = stripTrailingPunctuation(m[1] ?? '');
    return isSolanaAddress(address)
      ? [{ address, hint: 'unknown', source: 'solana-uri' } satisfies Candidate]
      : [];
  });
}

function bareCandidates(input: string): Candidate[] {
  return input
    .split(BARE_TOKEN_SEPARATOR_RE)
    .filter(isSolanaAddress)
    .map((address) => ({ address, hint: 'unknown', source: 'raw' }));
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
