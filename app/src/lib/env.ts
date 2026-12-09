// Expo inlines EXPO_PUBLIC_* at build time. These are public by design: never put a secret in one.

const DEFAULT_SOLANA_RPC_URL = 'https://api.mainnet-beta.solana.com'

/**
 * Mainnet RPC for wallet reads (holdings, Seeker Genesis Token, .skr names). An empty value, as copied
 * from .env.example, falls back to the public endpoint rather than producing a broken URL.
 */
export const SOLANA_RPC_URL = process.env.EXPO_PUBLIC_SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC_URL
