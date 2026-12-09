import type { Verdict } from '@xray/shared'

/**
 * The subline as it reads under the headline. Shared's subline starts by repeating the headline ("5 things to
 * watch · 2 we couldn't check"), so under the big count it continues instead: "and 2 we couldn't check".
 */
export function continuation(headline: string, subline: string): string {
  if (subline === headline) {
    return 'Nothing else to watch'
  }
  const lead = `${headline} · `
  return subline.startsWith(lead) ? `and ${subline.slice(lead.length)}` : subline
}

/** The verdict as a screen reader says it: "5 things to watch, and 2 we couldn't check." */
export function spokenVerdict(verdict: Verdict): string {
  // A screen reader reads "·" as a symbol name, so it becomes a comma.
  const rest = continuation(verdict.headline, verdict.subline).replaceAll(' · ', ', ')
  return `${verdict.headline}, ${rest}${rest.endsWith('.') ? '' : '.'}`
}
