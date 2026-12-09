export const THRESHOLDS = {
  liquidityUsd: { red: 10_000, yellow: 50_000 },
  ageHours: { red: 24, yellow: 7 * 24 },
  top10Pct: { red: 50, yellow: 30 },
  devPct: { red: 10, yellow: 3 },
  sellRatio: { red: 3, yellow: 1.5 },
  lockedPctYellowBelow: 50,
  trust: { red: 30, yellow: 60 },
  issuerMinGtScore: 80,
  /** The liquidity-lock check only matters for pools younger than this many days (or of unknown age). */
  lockRelevantDays: 30,
  /** Listed-token caps only hold up to these bounds; beyond them the ordinary grading applies. */
  sellingListedRedRatio: 10,
  holdersListedMaxPct: 90,
  communityListedGreenBelow: 25,
  alertDrop: { liquidity: 0.3, price: 0.3 },
  /** Below this many trades in the last hour, selling falls back to the 24h window. */
  minHourlyTrades: 20,
} as const;

/** A pool counts as "major" (for token age) when it holds at least this much. */
export const MAJOR_POOL_MIN_RESERVE_USD = 1_000;
