/**
 * Checks on text the user types, matching the limits in openapi.json, so
 * that nothing the server would refuse is sent.
 */

/** Counts characters as the server does (code points), so an emoji is one. */
function characterCount(text: string): number {
  return [...text].length
}

/** Why `text` is too long for a field limited to `max` characters, or `null`. */
export function tooLongError(text: string, max: number): string | null {
  const count = characterCount(text)
  return count > max ? `Use ${max} characters or fewer (this is ${count})` : null
}

/** Whether `text` has nothing in it but spaces. */
export function isBlank(text: string): boolean {
  return text.trim() === ''
}
