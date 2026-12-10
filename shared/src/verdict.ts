import { ageSeconds, formatAge, formatPct, formatUsd, plural } from './format';
import { THRESHOLDS } from './thresholds';
import type { Check, CheckId, Status, TxWindow, Verdict, XrayReport } from './types';

const UNKNOWN_SENTENCE = "We couldn't check this.";
const ISSUER_SENTENCE = 'The issuer can freeze or create tokens. This is normal for company-issued tokens like USDC.';

const SRC_TOKEN = 'GeckoTerminal token info';
const SRC_POOLS = 'GeckoTerminal pools';
const SRC_COMMUNITY = 'GeckoTerminal community';

type Draft = { status: Status; sentence: string; value: string };

const unknown = (): Draft => ({ status: 'unknown', sentence: UNKNOWN_SENTENCE, value: '—' });

/** A usable measurement: finite and not negative. Anything else is treated as unknown. */
function valid(n: number | null): number | null {
  return n !== null && Number.isFinite(n) && n >= 0 ? n : null;
}

/** Red above `red`, yellow above `yellow`, otherwise green. Higher values are worse. */
function higherIsWorse(n: number, t: { red: number; yellow: number }): Status {
  return n > t.red ? 'red' : n > t.yellow ? 'yellow' : 'green';
}

/** Red below `red`, yellow below `yellow`, otherwise green. Lower values are worse. */
function lowerIsWorse(n: number, t: { red: number; yellow: number }): Status {
  return n < t.red ? 'red' : n < t.yellow ? 'yellow' : 'green';
}

/** A widely recognised token: CoinGecko lists it and GeckoTerminal verifies it or scores it highly. */
export function isListed(r: XrayReport): boolean {
  return r.token.coingeckoCoinId !== null && (r.security.gtVerified === true || (r.security.gtScore ?? 0) >= THRESHOLDS.issuerMinGtScore);
}

/** CoinGecko's raw authority value: 'no' = revoked; any other non-empty string = still present. */
function authorityCheck(raw: string | null, r: XrayReport, copy: { green: string; red: string }): Draft {
  if (raw === null || raw === '') return unknown();
  if (raw === 'no') return { status: 'green', sentence: copy.green, value: 'Revoked' };
  if (isListed(r)) return { status: 'yellow', sentence: ISSUER_SENTENCE, value: 'Enabled' };
  return { status: 'red', sentence: copy.red, value: 'Enabled' };
}

function mint(r: XrayReport): Draft {
  return authorityCheck(r.security.mintAuthority, r, {
    green: 'Nobody can create more of this token, so your share cannot be diluted.',
    red: 'The creator can still create more tokens, which would water down yours.',
  });
}

function freeze(r: XrayReport): Draft {
  return authorityCheck(r.security.freezeAuthority, r, {
    green: 'Nobody can freeze your tokens.',
    red: 'The creator can freeze your tokens so you cannot move or sell them.',
  });
}

function honeypot(r: XrayReport): Draft {
  const v = r.security.isHoneypot;
  if (v === true) return { status: 'red', sentence: 'Tests show people may be unable to sell this token at all.', value: 'Blocked' };
  // A clean test is not a promise: the value says what was found, not that selling will work.
  if (v === false) return { status: 'green', sentence: 'Tests found nothing stopping people from selling this token.', value: 'No block found' };
  return unknown();
}

function liquidity(r: XrayReport): Draft {
  const usd = valid(r.liquidity.totalReserveUsd);
  if (usd === null) return unknown();
  const value = formatUsd(usd);
  const status = lowerIsWorse(usd, THRESHOLDS.liquidityUsd);
  const sentence = {
    red: `Only ${value} is in its trading pools, so a few sellers can crash the price.`,
    yellow: `Only ${value} is in its trading pools, so big trades can move the price a lot.`,
    green: `${value} is in its trading pools, enough for everyday trades.`,
  }[status as 'red' | 'yellow' | 'green'];
  return { status, sentence, value };
}

function age(r: XrayReport, now: Date): Draft {
  const seconds = ageSeconds(r.liquidity.oldestPoolCreatedAt, now);
  if (seconds === null) return unknown();
  const value = formatAge(r.liquidity.oldestPoolCreatedAt, now);
  const hours = seconds / 3600;
  const ago = value === 'just now' ? value : `${value} ago`;
  const status = lowerIsWorse(hours, THRESHOLDS.ageHours);
  const sentence = {
    red: `Its oldest active trading pool opened ${ago}, and brand-new tokens are the riskiest.`,
    yellow: `Its oldest active trading pool opened ${ago}, so it has little track record.`,
    green: `Its oldest active trading pool opened ${ago}.`,
  }[status as 'red' | 'yellow' | 'green'];
  return { status, sentence, value };
}

const LISTED_HOLDERS = (value: string) =>
  `The top 10 wallets hold ${value}. For a token listed on CoinGecko these are often exchanges and treasuries.`;

function holders(r: XrayReport): Draft {
  const pct = valid(r.security.top10Pct);
  if (pct === null) return unknown();
  const value = formatPct(pct);
  const raw = higherIsWorse(pct, THRESHOLDS.top10Pct);
  // Top wallets of a listed token are usually exchanges and treasuries, so red is held at yellow, up to a ceiling.
  if (raw === 'red' && isListed(r) && pct <= THRESHOLDS.holdersListedMaxPct) {
    return { status: 'yellow', sentence: LISTED_HOLDERS(value), value };
  }
  return { status: raw, sentence: `The top 10 wallets hold ${value} of the supply; some may be exchanges or pools, not people.`, value };
}

function dev(r: XrayReport): Draft {
  const pct = valid(r.security.developerHoldingPct);
  if (pct === null) return unknown();
  const value = formatPct(pct);
  const status = higherIsWorse(pct, THRESHOLDS.devPct);
  const sentence = {
    red: `The creator holds ${value} of the supply and could sell it all at once.`,
    yellow: `The creator holds ${value} of the supply, which is worth keeping an eye on.`,
    green: `The creator holds only ${value} of the supply.`,
  }[status as 'red' | 'yellow' | 'green'];
  return { status, sentence, value };
}

/** Last hour, unless it is too quiet to read; then the last 24 hours. Summed over the token's own pools. */
function pickWindow(r: XrayReport): { window: TxWindow | null; label: string } {
  const { h1, h24 } = r.liquidity.tx;
  if (h1 !== null && h1.buyers + h1.sellers >= THRESHOLDS.minHourlyTrades) return { window: h1, label: 'the last hour' };
  return { window: h24, label: 'the last 24 hours' };
}

/** Graded on distinct wallets, not trades, so a swarm of tiny wash trades cannot tip the ratio. */
function selling(r: XrayReport): Draft {
  const { window, label } = pickWindow(r);
  const buyers = valid(window?.buyers ?? null);
  const sellers = valid(window?.sellers ?? null);
  if (buyers === null || sellers === null || buyers + sellers === 0) return unknown();
  const ratio = sellers / Math.max(buyers, 1);
  const raw = higherIsWorse(ratio, THRESHOLDS.sellRatio);
  const counts = `In ${label}, ${plural(sellers, 'wallet')} sold and ${buyers} bought`;
  const value = `${plural(sellers, 'seller')} / ${plural(buyers, 'buyer')}`;
  // Arbitrage and rebalancing flow on listed tokens can look like dumping; red is held at yellow, up to a ceiling.
  if (raw === 'red' && isListed(r) && ratio <= THRESHOLDS.sellingListedRedRatio) {
    return { status: 'yellow', sentence: `${counts}. Tokens listed on CoinGecko often see this.`, value };
  }
  const sentence = {
    red: `${counts}, so people are dumping it.`,
    yellow: `${counts}, so sales are outpacing purchases.`,
    green: ratio > 1 ? `${counts}, slightly more sellers than buyers.` : `${counts}, so sales are not outpacing purchases.`,
  }[raw as 'red' | 'yellow' | 'green'];
  return { status: raw, sentence, value };
}

function locked(r: XrayReport): Draft {
  const pct = valid(r.liquidity.topPool?.lockedLiquidityPct ?? null);
  if (pct === null) return unknown();
  const value = formatPct(pct);
  if (pct < THRESHOLDS.lockedPctYellowBelow) {
    return { status: 'yellow', sentence: `Only ${value} of the main pool's liquidity is locked; the rest could be pulled out.`, value };
  }
  return { status: 'green', sentence: `${value} of the main pool's liquidity is locked, so that part can't be pulled out for now.`, value };
}

/** Lock status only matters while a pool is young or its age is unknown. */
function lockRelevant(r: XrayReport, now: Date): boolean {
  // The main pool's age, not the oldest pool's: a scammer's old dust pool must not hide a young main pool.
  const seconds = ageSeconds(r.liquidity.topPool?.createdAt ?? null, now);
  return seconds === null || seconds < THRESHOLDS.lockRelevantDays * 86400;
}

function trust(r: XrayReport): Draft {
  const score = valid(r.security.gtScore);
  if (score === null) return unknown();
  const shown = Math.round(score);
  const status = lowerIsWorse(score, THRESHOLDS.trust);
  const sentence = {
    red: `GeckoTerminal rates it ${shown} out of 100, which is a low trust score.`,
    yellow: `GeckoTerminal rates it ${shown} out of 100, which is a middling trust score.`,
    green: `GeckoTerminal rates it ${shown} out of 100, which is a good trust score.`,
  }[status as 'red' | 'yellow' | 'green'];
  return { status, sentence, value: `${shown} / 100` };
}

function community(r: XrayReport): Draft {
  const n = valid(r.community.susReports);
  if (n === null) return unknown();
  const value = plural(n, 'report');
  if (n === 0) return { status: 'green', sentence: 'Nobody has reported this token as suspicious.', value };
  const reported = `${plural(n, 'person', 'people')} reported one of its trading pools as suspicious on GeckoTerminal.`;
  // Reports pile up on widely traded tokens, so a listed token stays green until the count gets large.
  if (isListed(r) && n < THRESHOLDS.communityListedGreenBelow) {
    return { status: 'green', sentence: `${reported} This is common for listed tokens.`, value };
  }
  return { status: 'yellow', sentence: reported, value };
}

type Spec = {
  id: CheckId;
  title: string;
  source: string;
  run: (r: XrayReport, now: Date) => Draft;
  /** When false the check is left out of the verdict entirely. */
  applies?: (r: XrayReport, now: Date) => boolean;
};

const SPECS: Spec[] = [
  { id: 'mint', title: 'Can the creator print more?', source: SRC_TOKEN, run: mint },
  { id: 'freeze', title: 'Can the creator freeze your tokens?', source: SRC_TOKEN, run: freeze },
  { id: 'honeypot', title: 'Can you sell it?', source: SRC_TOKEN, run: honeypot },
  { id: 'liquidity', title: 'Is there real money behind it?', source: SRC_POOLS, run: liquidity },
  { id: 'age', title: 'How old is it?', source: SRC_POOLS, run: age },
  { id: 'holders', title: 'Do a few wallets own most of it?', source: SRC_TOKEN, run: holders },
  { id: 'dev', title: 'Does the creator hold a lot?', source: SRC_TOKEN, run: dev },
  { id: 'selling', title: 'Are people dumping it?', source: SRC_POOLS, run: selling },
  { id: 'locked', title: 'Is the liquidity locked?', source: SRC_POOLS, run: locked, applies: lockRelevant },
  { id: 'trust', title: 'GeckoTerminal trust score', source: SRC_TOKEN, run: trust },
  { id: 'community', title: 'Community reports', source: SRC_COMMUNITY, run: community },
];

/** Every check in report order, before any data exists (e.g. for a scanning view). */
export const CHECK_TITLES: readonly { id: CheckId; title: string }[] = SPECS.map(({ id, title }) => ({ id, title }));

/** Nothing bad found, but more than half the checks could not run. */
const lacksData = (reds: number, yellows: number, unknowns: number, total: number): boolean =>
  reds === 0 && yellows === 0 && unknowns * 2 > total;

/**
 * The verdict headline for a tone and its counts: "2 red flags", "1 thing to watch", "No red flags found",
 * "Not enough data". The only place this copy lives, so the result card and anything that repeats it later (the
 * app's recent checks) can't drift apart.
 */
export function headlineFor({ tone, reds, yellows }: { tone: Status; reds: number; yellows: number }): string {
  if (tone === 'unknown') return 'Not enough data';
  if (tone === 'red') return plural(reds, 'red flag');
  if (tone === 'yellow') return plural(yellows, 'thing to watch', 'things to watch');
  return 'No red flags found';
}

/** The tone first, then the headline from it, so a "Not enough data" headline can never sit in a green card. */
function lead(reds: number, yellows: number, unknowns: number, total: number): { headline: string; tone: Status } {
  const tone: Status = lacksData(reds, yellows, unknowns, total) ? 'unknown' : reds > 0 ? 'red' : yellows > 0 ? 'yellow' : 'green';
  return { headline: headlineFor({ tone, reds, yellows }), tone };
}

/** Counts of each non-empty category joined with " · "; says so plainly when everything is clean. */
function subline(reds: number, yellows: number, unknowns: number, total: number): string {
  if (lacksData(reds, yellows, unknowns, total)) return `We couldn't check ${unknowns} of ${total} things.`;
  const parts = [
    reds > 0 ? plural(reds, 'red flag') : null,
    yellows > 0 ? plural(yellows, 'thing to watch', 'things to watch') : null,
    unknowns > 0 ? `${unknowns} we couldn't check` : null,
  ].filter((p): p is string => p !== null);
  return parts.length > 0 ? parts.join(' · ') : `All ${total} checks found nothing worrying`;
}

/**
 * Report sections whose failure leaves checks that can be red unknown: `info` (mint, freeze, honeypot, holders,
 * creator, trust) and `pools` (age, selling, community).
 */
const RED_FLAG_SECTIONS: readonly string[] = ['info', 'pools'];

/**
 * Whether a report's red-flag count is complete: neither its token info nor its pools call failed. A snapshot or a
 * Watch baseline built from any other report would undercount red flags (I1, R102).
 */
export function countsEveryRedFlag(report: Pick<XrayReport, 'partial'>): boolean {
  return !report.partial.some((section) => RED_FLAG_SECTIONS.includes(section));
}

export function evaluate(report: XrayReport, now: Date): Verdict {
  const checks: Check[] = SPECS.filter((spec) => spec.applies?.(report, now) ?? true).map(({ id, title, source, run }) => ({ id, title, source, ...run(report, now) }));
  const count = (s: Status): number => checks.filter((c) => c.status === s).length;
  const reds = count('red');
  const yellows = count('yellow');
  const unknowns = count('unknown');
  const { headline, tone } = lead(reds, yellows, unknowns, checks.length);
  return { reds, yellows, unknowns, tone, headline, subline: subline(reds, yellows, unknowns, checks.length), checks };
}
