import { createSolanaMainnet, type SolanaCluster } from '@wallet-ui/react-native-kit'
import { createContext, useContext, type PropsWithChildren } from 'react'

import { createSolanaClient, type SolanaClient } from '@/features/cluster/data-access/create-solana-client'
import { SOLANA_RPC_URL } from '@/lib/env'

export interface ClusterContextValue {
  client: SolanaClient
  cluster: SolanaCluster
}

// Fixed to mainnet: holdings, Seeker Genesis Tokens and .skr names only exist there, and there is no
// switcher to get wrong. Sign In With Solana does not depend on the cluster.
const cluster = createSolanaMainnet({ label: 'Mainnet', url: SOLANA_RPC_URL })
const value: ClusterContextValue = { client: createSolanaClient(cluster), cluster }

const ClusterContext = createContext<ClusterContextValue | undefined>(undefined)

export function ClusterProvider({ children }: PropsWithChildren) {
  return <ClusterContext.Provider value={value}>{children}</ClusterContext.Provider>
}

export function useAppCluster() {
  const context = useContext(ClusterContext)
  if (!context) {
    throw new Error('useAppCluster must be used within ClusterProvider')
  }
  return context
}
