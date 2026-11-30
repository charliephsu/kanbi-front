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

/** A calendar day, written as `yyyy-MM-dd` (as a date input gives it). */
export function isCalendarDay(text: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && DateTime.fromISO(text).isValid
}

/**
 * The first millisecond (00:00:00.000) of a calendar day in a time zone, as
 * a UTC timestamp, such as "2026-12-03T05:00:00.000Z" for 3 Dec in New York.
 */
export function startOfDayUtc(day: string, timeZone: string): string {
  return utcIso(DateTime.fromISO(day, { zone: timeZone }).startOf('day'))
}

/**
 * The last millisecond (23:59:59.999) of a calendar day in a time zone, as
 * a UTC timestamp, such as "2026-12-04T04:59:59.999Z" for 3 Dec in New York.
 */
export function endOfDayUtc(day: string, timeZone: string): string {
  return utcIso(DateTime.fromISO(day, { zone: timeZone }).endOf('day'))
}

function utcIso(instant: DateTime): string {
  const iso = instant.toUTC().toISO()
  if (iso === null) throw new Error(`Not a valid instant: ${instant.invalidExplanation}`)
  return iso
}
