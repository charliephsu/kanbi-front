import { DateTime } from 'luxon'

/**
 * Shows an API timestamp (UTC with an explicit offset) in a time zone, such
 * as "5 Jan 2026, 09:30 UTC" or "5 Jul 2026, 05:30 GMT-4". Luxon works out
 * the offset, daylight saving included; the app never does offset maths.
 */
export function formatTimestamp(iso: string, timeZone: string): string {
  return DateTime.fromISO(iso, { zone: timeZone, locale: 'en-GB' }).toFormat(
    'd LLL yyyy, HH:mm ZZZZ',
  )
}
