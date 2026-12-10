import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MobileWalletProvider } from '@wallet-ui/react-native-kit'
import type { PropsWithChildren, ReactNode } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'

import { ClusterProvider, useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { AuthProvider } from '@/features/wallet/data-access/auth-provider'
import { APP_IDENTITY } from '@/features/wallet/util/app-identity'
import { colors } from '@/theme/tokens'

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
    <MobileWalletProvider cluster={cluster} identity={APP_IDENTITY}>
      <AuthProvider>{children}</AuthProvider>
    </MobileWalletProvider>
  )
}
