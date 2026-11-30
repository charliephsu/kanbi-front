# 07: Settings and Timezone

**What to build:** A Settings page shows my Timezone as stored on the server and lets me pick a new one from a searchable list of every time zone. Every date and time in the app is shown in my Timezone and updates the moment I change it.

**Blocked by:** 05 (Task dialog: view, edit, delete)

**Status:** ready-for-agent

- [ ] The `/settings` page loads the Timezone from the server and shows it as it is, without guessing from the browser.
- [ ] A labelled, searchable picker lists every IANA zone from `Intl.supportedValuesOf('timeZone')`.
- [ ] Changing the Timezone takes effect immediately and is saved. A failure puts the old value back and shows the error.
- [ ] Every timestamp in the app (the Task dialog so far) shows in the Timezone, using a library that understands time zones, not hand-rolled offset maths.
- [ ] Changing the Timezone updates the visible timestamps without a reload.
- [ ] The fake backend stores the Timezone, and rejects any field other than `timezone`.
- [ ] Vitest page tests cover loading, changing the Timezone with the dialog timestamps re-rendering, a non-UTC zone, and rollback on failure.

## Comments

### 2026-11-29: note from ticket 05 (agent)

- Every timestamp goes through `formatTimestamp(iso, timeZone)` in `src/time.ts`. `TaskDialog.vue` passes a `timeZone = 'UTC'` constant for now: switch it to the Settings store's Timezone.
- `formatTimestamp` uses `Intl.DateTimeFormat`, which is fine for display. The spec asks for a time zone library (date-fns-tz or Luxon) for the date-range maths, so decide here whether formatting should use it too.
