import type { Verdict } from '@xray/shared'
import { AccessibilityInfo } from 'react-native'

import type { ApiErrorKind } from '@/api/errors'
import { errorCopy } from '@/features/xray/error-copy'
import { spokenVerdict } from '@/features/xray/verdict-copy'

/** What the scan ended on: a verdict, or the failure that stopped it. */
export type ScanOutcome = { verdict: Verdict } | { address: string; errorKind: ApiErrorKind }

/** The sentence a screen reader hears when the scan gives way to the answer. */
export function outcomeAnnouncement(outcome: ScanOutcome): string {
  return 'verdict' in outcome ? spokenVerdict(outcome.verdict) : errorCopy(outcome.errorKind, outcome.address).title
}

/**
 * Says it aloud. The scan overlay that held screen-reader focus is gone by now, so without this a TalkBack user
 * would hear "X-raying…" and then nothing.
 */
export function announce(message: string): void {
  AccessibilityInfo.announceForAccessibility(message)
}
