import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { AppIdentity } from '@wallet-ui/react-native-kit'
import { MobileWalletProvider } from '@wallet-ui/react-native-kit'
import type { PropsWithChildren, ReactNode } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'

import { ClusterProvider, useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { AuthProvider } from '@/features/wallet/data-access/auth-provider'
import { colors } from '@/theme/tokens'

// What the wallet app shows when it asks the person to approve. The uri follows the template's
// `<scheme>://<slug>` pattern with our scheme.
const identity: AppIdentity = { name: 'Token X-ray', uri: 'tokenxray://token-xray' }
const queryClient = new QueryClient()

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <GestureHandlerRootView style={{ backgroundColor: colors.ground, flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <ClusterProvider>
          <AppWalletProvider>{children}</AppWalletProvider>
        </ClusterProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  )
}

function AppWalletProvider({ children }: PropsWithChildren) {
  const { cluster } = useAppCluster()

  return (
    <MobileWalletProvider cluster={cluster} identity={identity}>
      <AuthProvider>{children}</AuthProvider>
    </MobileWalletProvider>
  )
}
