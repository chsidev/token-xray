/**
 * Joins class names, skipping falsy parts. It does not resolve conflicts, so components only let callers
 * add layout classes (margin, flex, width) and never pass a second value for a property they already set.
 */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}
