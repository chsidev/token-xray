import { createSolanaRpc } from '@solana/kit'

import { SOLANA_RPC_URL } from '@/lib/env'

// .skr domains and Seeker Genesis Tokens live on mainnet, the app's only cluster.
export const mainnetRpc = createSolanaRpc(SOLANA_RPC_URL)
