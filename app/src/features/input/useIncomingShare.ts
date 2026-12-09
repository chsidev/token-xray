import { extractCandidates, type Candidate } from '@xray/shared'
import { useShareIntent } from 'expo-share-intent'
import { useEffect, useEffectEvent, useRef } from 'react'

/**
 * Text shared to the app from another one (a Telegram post, a link from X): finds the Solana addresses in it and
 * hands them over, once per share. The share is cleared as soon as it is handled, so it can't fire again on a
 * re-render or when the app comes back to the foreground. A share Android couldn't read (no text in it) is handed
 * over as an empty list, so the person still hears that nothing was found.
 */
export function useIncomingShare(onCandidates: (candidates: Candidate[]) => void): void {
  const { error, hasShareIntent, resetShareIntent, shareIntent } = useShareIntent()
  // The share (or failure) already handed over; guards against the effect running twice for one share.
  const handled = useRef<unknown>(null)
  const deliver = useEffectEvent((text: string) => onCandidates(extractCandidates(text)))
  const reset = useEffectEvent(() => resetShareIntent())

  useEffect(() => {
    if (!hasShareIntent && error === null) {
      handled.current = null
      return
    }
    const current = hasShareIntent ? shareIntent : error
    if (handled.current === current) {
      return
    }
    handled.current = current
    // Android puts what was shared in `text`, links included; `webUrl` is only the first link found in it.
    deliver(shareIntent.text ?? shareIntent.webUrl ?? '')
    reset()
  }, [error, hasShareIntent, shareIntent])
}
