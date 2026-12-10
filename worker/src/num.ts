/** The one numeric parser: finite numbers and numeric strings pass; everything else is null. */
export function num(x: unknown): number | null {
  if (typeof x === 'number') return Number.isFinite(x) ? x : null;
  if (typeof x === 'string' && x.trim() !== '') {
    const n = Number(x);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** CoinGecko reports about 0 for tokens whose total is not computed yet; below $1 it counts as unknown (R61). */
const MIN_COMPUTED_RESERVE_USD = 1;

/** A total_reserve_in_usd value, or null when it is missing, unparseable or not computed yet. */
export function computedReserve(x: unknown): number | null {
  const n = num(x);
  return n !== null && n >= MIN_COMPUTED_RESERVE_USD ? n : null;
}
