export type Candidate = {
  address: string;
  hint: 'token' | 'pool' | 'unknown';
  source: 'raw' | 'url' | 'solana-uri';
};

export type Status = 'red' | 'yellow' | 'green' | 'unknown';

export type CheckId =
  | 'mint'
  | 'freeze'
  | 'honeypot'
  | 'liquidity'
  | 'age'
  | 'holders'
  | 'dev'
  | 'selling'
  | 'locked'
  | 'trust'
  | 'community';

/** Trades and distinct wallets in one GeckoTerminal window. */
export type TxWindow = { buys: number; sells: number; buyers: number; sellers: number };

export type XrayReport = {
  address: string;
  resolvedFrom: 'token' | 'pool';
  fetchedAt: string;
  partial: string[];
  token: {
    name: string;
    symbol: string;
    imageUrl: string | null;
    priceUsd: number | null;
    change24hPct: number | null;
    coingeckoCoinId: string | null;
  };
  security: {
    /** CoinGecko's raw value: 'no' = revoked, 'yes' or a key = present, null = unknown. */
    mintAuthority: string | null;
    freezeAuthority: string | null;
    isHoneypot: boolean | 'unknown' | null;
    gtScore: number | null;
    gtVerified: boolean | null;
    developerHoldingPct: number | null;
    top10Pct: number | null;
    holdersCount: number | null;
  };
  liquidity: {
    totalReserveUsd: number | null;
    oldestPoolCreatedAt: string | null;
    poolCount: number;
    /** Trades summed over the returned pools whose base token is this token; null when no pool reports a window. */
    tx: { h1: TxWindow | null; h24: TxWindow | null };
    topPool: {
      address: string;
      dex: string | null;
      reserveUsd: number | null;
      /** When the top pool opened; null when unknown. */
      createdAt: string | null;
      lockedLiquidityPct: number | null;
      h1: TxWindow | null;
      h24: TxWindow | null;
    } | null;
  };
  community: { susReports: number | null };
};

export type Check = {
  id: CheckId;
  status: Status;
  title: string;
  sentence: string;
  /** Short number or state shown on the row; '—' when unknown. */
  value: string;
  /** Where the data came from, e.g. "GeckoTerminal pools". */
  source: string;
};

export type Verdict = {
  reds: number;
  yellows: number;
  unknowns: number;
  /** The colour the headline leads with; decided by the same branch that picks the headline. */
  tone: Status;
  headline: string;
  subline: string;
  checks: Check[];
};

export type Snapshot = {
  address: string;
  symbol: string;
  priceUsd: number | null;
  totalReserveUsd: number | null;
  reds: number;
  at: string;
};

export type AlertEvent = {
  address: string;
  kind: 'liquidity_drop' | 'price_drop' | 'new_red_flag';
  title: string;
  body: string;
};
