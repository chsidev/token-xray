import { useQuery } from '@tanstack/react-query'
import { evaluate, isSolanaAddress, type Verdict, type XrayReport } from '@xray/shared'
import { useMemo } from 'react'

import { getReport } from '@/api/client'
import { ApiClientError, isRetryable } from '@/api/errors'

/** The Worker caches a report for 60 s, so asking again sooner can't return anything newer. */
const STALE_MS = 60_000

export const reportQueryKey = (address: string) => ['xray', address] as const

export type ReportState = {
  /** The report, once one has arrived. A failed refetch keeps the last good one. */
  report: XrayReport | undefined
  verdict: Verdict | undefined
  /** The failure, when there is no report to show. Anything unexpected reads as `upstream`. */
  error: ApiClientError | null
  /** When `error` happened (ms), so a rate-limit countdown survives a re-render. */
  errorAt: number
  /** True while the first answer, or a retry after a failure, is on its way. */
  isLoading: boolean
  retry: () => void
}

export function useReport(address: string): ReportState {
  const query = useQuery({
    enabled: isSolanaAddress(address),
    queryFn: ({ signal }) => getReport(address, signal),
    queryKey: reportQueryKey(address),
    // One more try for a flaky network or upstream; invalid, not found and rate limited answer the same again.
    retry: (failureCount, error) => failureCount < 1 && isRetryable(error),
    staleTime: STALE_MS,
  })

  const report = query.data
  // react-query hands back the same object until the data changes (structural sharing), so this runs once per
  // new fetchedAt rather than on every render.
  const verdict = useMemo(() => (report ? evaluate(report, new Date()) : undefined), [report])

  const failure = report ? null : query.error
  const error =
    failure === null
      ? null
      : failure instanceof ApiClientError
        ? failure
        : new ApiClientError('upstream', { cause: failure })

  return {
    error,
    errorAt: query.errorUpdatedAt,
    isLoading: query.isPending || (query.isError && query.isFetching),
    report,
    retry: () => {
      query.refetch().catch(() => undefined)
    },
    verdict,
  }
}
