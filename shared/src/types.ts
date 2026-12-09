export type Candidate = {
  address: string;
  hint: 'token' | 'pool' | 'unknown';
  source: 'raw' | 'url' | 'solana-uri';
};
