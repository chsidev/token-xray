import { plural, type Check, type Status, type Verdict } from '@xray/shared'

// Problems first, then what's fine, then what we couldn't check: the order a person should read a report in.
const RANK: Record<Status, number> = { red: 0, yellow: 1, green: 2, unknown: 3 }

/** The checks, worst first. Stable, so checks with the same status keep the report's order. */
export function bySeverity(checks: readonly Check[]): Check[] {
  return [...checks].sort((a, b) => RANK[a.status] - RANK[b.status])
}

/**
 * The colour a verdict leads with. Mirrors the headline in shared/verdict.ts: red flags, then things to watch;
 * with neither, "not enough data" when more than half the checks couldn't run, otherwise clean.
 */
export function verdictStatus(verdict: Verdict): Status {
  if (verdict.reds > 0) {
    return 'red'
  }
  if (verdict.yellows > 0) {
    return 'yellow'
  }
  return verdict.unknowns * 2 > verdict.checks.length ? 'unknown' : 'green'
}

/** "11 checks: 2 red flags, 3 to watch, 5 OK, 1 not checked", for a screen reader. */
export function describeTally(verdict: Verdict): string {
  const greens = verdict.checks.length - verdict.reds - verdict.yellows - verdict.unknowns
  const parts = [
    verdict.reds > 0 ? plural(verdict.reds, 'red flag') : null,
    verdict.yellows > 0 ? `${verdict.yellows} to watch` : null,
    greens > 0 ? `${greens} OK` : null,
    verdict.unknowns > 0 ? `${verdict.unknowns} not checked` : null,
  ].filter(Boolean)
  return `${plural(verdict.checks.length, 'check')}: ${parts.join(', ')}`
}
