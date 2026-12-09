// Expo inlines EXPO_PUBLIC_* at build time. These are public by design: never put a secret in one.

const DEFAULT_SOLANA_RPC_URL = 'https://api.mainnet-beta.solana.com'

/**
 * Mainnet RPC for wallet reads (holdings, Seeker Genesis Token, .skr names). An empty value, as copied
 * from .env.example, falls back to the public endpoint rather than producing a broken URL.
 */
export const SOLANA_RPC_URL = process.env.EXPO_PUBLIC_SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC_URL

const DEFAULT_API_URL = 'https://token-xray.xray-worker.workers.dev'

/**
 * The Token X-ray Worker, which holds the CoinGecko key so the app never does. An empty value falls back to the
 * live Worker. A trailing slash is dropped so paths join cleanly.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL?.trim() || DEFAULT_API_URL).replace(/\/+$/, '')
