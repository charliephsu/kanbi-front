/**
 * Shows an API timestamp (UTC with an explicit offset) in a time zone, such
 * as "5 Jan 2026, 09:30 UTC".
 */
export function formatTimestamp(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'short',
  }).format(new Date(iso))
}
