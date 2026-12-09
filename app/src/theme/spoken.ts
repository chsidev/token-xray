/** Already ends like a sentence: a full stop, question or exclamation mark, or an ellipsis. */
const ENDED = /[.?!…]$/

/**
 * Joins pieces of an accessibility label into sentences: each part ends with its own punctuation, or a full stop
 * if it has none, so a screen reader pauses between them and never reads "this.." or runs a title into the next
 * line. Missing and blank parts are skipped.
 */
export function spoken(...parts: (string | null | undefined | false)[]): string {
  return parts
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter((part) => part.length > 0)
    .map((part) => (ENDED.test(part) ? part : `${part}.`))
    .join(' ')
}
