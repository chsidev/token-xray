import { useQuery } from '@tanstack/react-query'
import { useIsFocused } from 'expo-router'

import { useAppActive } from '@/features/wallet/data-access/use-app-active'
import { getHoldings, type Holding } from '@/features/wallet/holdings'
import type { WalletXray } from '@/features/wallet/rank'
import { formatError } from '@/features/wallet/util/format-error'
import { xrayHoldings } from '@/features/wallet/xray-holdings'
import { SOLANA_RPC_URL } from '@/lib/env'

/**
 * A wallet's holdings stay fresh for 5 minutes. Coming back to the tab sooner shows them as they were; later
 * than that, they're read again in the background while the old list stays up.
 */
export const HOLDINGS_STALE_MS = 5 * 60_000
// Keep a wallet that's out of view in memory for the session's back-and-forth; never on disk.
const GC_MS = 30 * 60_000

/**
 * The fungible tokens `owner` holds, straight from the Solana RPC, keyed by the address. While the tab is out of
 * view the query stops listening (`subscribed`), so returning to it fetches again only if the data is stale.
 */
export function useHoldings(owner: string) {
  const isFocused = useIsFocused()
  const isActive = useAppActive()

  return useQuery({
    // Waits while the wallet app is still in front after sign-in; see useAppActive.
    enabled: isActive,
    gcTime: GC_MS,
    queryFn: async ({ signal }) => {
      try {
        return await getHoldings(SOLANA_RPC_URL, owner, signal)
      } catch (error) {
        if (__DEV__) {
          const cause = error instanceof Error ? error.cause : undefined
          console.info(
            `holdings read failed: ${formatError(error)} (${cause === undefined ? 'no cause' : formatError(cause)})`,
          )
        }
        throw error
      }
    },
    queryKey: ['wallet', 'holdings', owner],
    // The screen has a Retry button; retrying on its own would lean on a public RPC that may be rate-limiting.
    retry: false,
    staleTime: HOLDINGS_STALE_MS,
    subscribed: isFocused,
  })
}

/**
 * Prices and checks `holdings` through the Worker. Keyed by the owner and the time the holdings were read, so it
 * runs once per read of the wallet and never on its own schedule. The last result for the same owner stays up
 * while a fresh read is checked.
 */
export function useHoldingsXray(owner: string, holdings: Holding[] | undefined, readAt: number) {
  const isFocused = useIsFocused()
  const isActive = useAppActive()

  return useQuery({
    enabled: isActive && holdings !== undefined && holdings.length > 0,
    gcTime: GC_MS,
    placeholderData: (previous: WalletXray | undefined, previousQuery) =>
      previousQuery?.queryKey[2] === owner ? previous : undefined,
    queryFn: ({ signal }) => xrayHoldings(holdings ?? [], undefined, signal),
    queryKey: ['wallet', 'xray', owner, readAt],
    retry: false,
    staleTime: Infinity,
    subscribed: isFocused,
  })
}
