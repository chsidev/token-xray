import { headlineFor, type Verdict } from '@xray/shared'

/**
 * The headline's count and its words, split so the count can lead in big type: "3 red flags" is 3 and "red flags".
 * The words come for any number, so while the count climbs to 3 the card reads "1 red flag", never "1 red flags".
 * Null for a headline without a count ("No red flags found", "Not enough data").
 */
export function countedHeadline(
  verdict: Pick<Verdict, 'headline' | 'reds' | 'tone' | 'yellows'>,
): { count: number; words: (shown: number) => string } | null {
  const match = /^(\d+) /.exec(verdict.headline)
  if (!match) {
    return null
  }
  const words = (shown: number) => headlineFor({ reds: shown, tone: verdict.tone, yellows: shown }).replace(/^\d+ /, '')
  return { count: Number(match[1]), words }
}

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
