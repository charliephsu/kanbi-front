# 07: Settings and Timezone

**What to build:** A Settings page shows my Timezone as stored on the server and lets me pick a new one from a searchable list of every time zone. Every date and time in the app is shown in my Timezone and updates the moment I change it.

**Blocked by:** 05 (Task dialog: view, edit, delete)

**Status:** finished

- [x] The `/settings` page loads the Timezone from the server and shows it as it is, without guessing from the browser.
- [x] A labelled, searchable picker lists every IANA zone from `Intl.supportedValuesOf('timeZone')`.
- [x] Changing the Timezone takes effect immediately and is saved. A failure puts the old value back and shows the error.
- [x] Every timestamp in the app (the Task dialog so far) shows in the Timezone, using a library that understands time zones, not hand-rolled offset maths.
- [x] Changing the Timezone updates the visible timestamps without a reload.
- [x] The fake backend stores the Timezone, and rejects any field other than `timezone`.
- [x] Vitest page tests cover loading, changing the Timezone with the dialog timestamps re-rendering, a non-UTC zone, and rollback on failure.

## Comments

### 2026-11-29: note from ticket 05 (agent)

- Every timestamp goes through `formatTimestamp(iso, timeZone)` in `src/time.ts`. `TaskDialog.vue` passes a `timeZone = 'UTC'` constant for now: switch it to the Settings store's Timezone.
- `formatTimestamp` uses `Intl.DateTimeFormat`, which is fine for display. The spec asks for a time zone library (date-fns-tz or Luxon) for the date-range maths, so decide here whether formatting should use it too.

### 2026-11-29: implemented (agent)

**What landed**

- **The store.** `src/stores/settings-store.ts` holds:
  - `timezone`: null until loaded; never guessed from the browser
  - `loadFailed`
  - `fetchSettings()`: always asks the server. An `ApiError` is recorded in `loadFailed` and not rethrown; its reason is shown app-wide.
  - `ensureSettings()`: loads only when nothing is held
  - `setTimezone(next)`: optimistic, takes the server's answer, and on failure rolls back **only if no later change was made** (a change counter), then rethrows
- **Loading.** `MainLayout` loads the Settings once for the whole app (`ensureTimezone()`). The Settings page always fetches fresh, so it shows the Timezone exactly as stored. A failed load shows "The Settings couldn't be loaded" with Retry. The Task dialog calls `ensureTimezone()` each time it opens, so a failed load is retried.
- **The picker.** The page has a `q-select` labelled "Timezone" with typing to search (`use-input`, `fill-input`). Its options are `Intl.supportedValuesOf('timeZone')` with **UTC** added: UTC is the API's default, and Node and some browsers leave it out of the list. Choosing a zone saves it; failures go through `reportFailure` (a 422 becomes a toast; `server` errors are toasted app-wide).
- **`useTimezone()`** (`src/composables/use-timezone.ts`) gives `formatInTimezone(iso)`, which shows "…" until the Timezone has loaded, and `ensureTimezone()`. **Every timestamp should use it** (ticket 08's Task List too). It reads the store, so timestamps re-render as soon as the Timezone changes.

**Decisions**

- **Display uses `Intl.DateTimeFormat`, not date-fns-tz or Luxon.** This answers ticket 05's note. `Intl` with `timeZone` reads the browser's IANA database, including daylight saving (tested: New York shows GMT-5 in January and GMT-4 in July), and the app does no offset maths, so the rule "not hand-rolled offset maths" holds. The spec's library advice is about date-range conversion (story 49), which formatting doesn't need. **Ticket 09** needs a real library for "midnight on this day in the Timezone, as UTC"; I recommend Luxon (`luxon` plus `@types/luxon`). The agent can't run `npm install`, so the user will need to install it.
- **Two fake behaviours the API doesn't document:**
  - the fake refuses a Timezone it doesn't know with a 422 on `timezone`, and accepts UTC
  - the fake's default Timezone is UTC, as `GET /settings`'s description says

**Test gaps**

- **The live re-render test switches pages.** It changes the Timezone on the Settings page, then goes back to the Board (client-side, no reload), where the dialog shows the new zone. Nothing on screen shows a timestamp and the picker at the same time, so a timestamp re-rendering *in place* isn't tested. The code is reactive (`formatInTimezone` reads the store), and the Task List (ticket 08) will make a direct test possible.
- `test/browser-gaps.ts` now also stubs `Element.prototype.scrollTo`, which Quasar's select uses.

**Tests:** `test/settings-page.test.ts` (10 tests) covers:

- showing the stored Timezone
- searching the zones
- saving a choice
- offering and saving UTC
- rollback with a toast for a 500 and for a 422
- a failed load with Retry
- a later choice surviving an earlier failure
- dialog timestamps in a non-UTC Timezone with daylight saving
- the dialog showing a newly chosen Timezone without a reload

`test/fake-kanbi.test.ts` gained 4 Settings contract tests. 119 tests pass, plus `typecheck`, `lint` and `prettier --check`. I checked the rollback and race fixes by breaking them on purpose.

**Review** (standards and spec, in parallel):

- **Fixed:**
  - a failed load that never recovered (the "Loading…" spinner stayed forever)
  - the rollback race
  - the duplicated "swallow `ApiError`" code (now in the store)
  - formatting in the Timezone in one place (`useTimezone`)
  - an `AppWrapper` type in the harness
  - a misnamed test
  - the fake's nested UTC check, and its invented zone rule now flagged
- **Kept:**
  - the Timezone as a plain `string` (with a doc comment)
  - two `GET /settings` calls when the Settings page opens: the page always shows the server's current value

### 2026-11-29: timestamps switched to Luxon (agent)

- At the user's request, `formatTimestamp` in `src/time.ts` now uses Luxon (`luxon` ^3.7 with `@types/luxon`, installed by the user) in place of `Intl.DateTimeFormat`. The app is now on one time zone library, ready for ticket 09's date ranges.
- The output is unchanged: `DateTime.fromISO(iso, { zone, locale: 'en-GB' }).toFormat('d LLL yyyy, HH:mm ZZZZ')` gives "5 Jan 2026, 09:30 UTC", "GMT+9", and "GMT-5"/"GMT-4" across daylight saving, exactly as before. The existing tests pin those strings and pass unchanged.
- This replaces the "Display uses `Intl.DateTimeFormat`" decision above.
