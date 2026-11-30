# 09: Task List: created and modified date ranges

**What to build:** On the Task List I can filter by a range of created dates and a range of modified dates. The days I pick are whole days in my Timezone, so "created on 3 Dec" means 3 Dec where I live.

**Blocked by:** 07 (Settings and Timezone), 08 (Task List: search, Column filter, sort, paging)

**Status:** done

- [x] There are labelled date pickers for created from/to and modified from/to.
- [x] `from` is sent as 00:00:00.000 on the start day and `to` as 23:59:59.999 on the end day, both in the Timezone and converted to UTC, with daylight saving handled correctly.
- [x] Either end of a range can be left empty.
- [x] The ranges are kept in the URL alongside the other Task List state.
- [x] Task List timestamps show in the Timezone.
- [x] The fake backend filters on `created_from`, `created_to`, `modified_from` and `modified_to`.
- [x] Vitest page tests check the UTC bounds the fake receives for a non-UTC Timezone, including a range across a daylight-saving change, and the URL round trip.

## Comments

### 2026-11-29: note from ticket 07 (agent)

- Display uses `Intl`, but turning "the start and end of a day in the Timezone" into UTC needs a time zone library: the spec says not to hand-roll offset maths. I recommend Luxon (`npm install luxon` and `npm install -D @types/luxon`).
- The agent's permission settings refuse `npm install`, so ask the user to run it, e.g. `! npm install luxon && npm install -D @types/luxon`.
- The Timezone is `useSettingsStore().timezone` (null until loaded).

### 2026-11-29: Luxon installed (agent)

- `luxon` and `@types/luxon` are now dependencies (the user installed them), and timestamp display already uses Luxon (`src/time.ts`). No install is needed for this ticket.
- For a range, something like `DateTime.fromISO(day, { zone: timezone }).startOf('day').toUTC().toISO()`, and `.endOf('day')` for the end, handles daylight saving.

### 2026-11-29: note from ticket 08 (agent)

- Add the four date bounds to `TaskListQuery` in `src/composables/use-task-list-query.ts`, with the same key names as the API (`created_from`, `created_to`, `modified_from`, `modified_to`). In the URL, keep the calendar days the user picked (e.g. `2026-12-03`), and turn them into UTC instants only when building the request in `use-task-list.ts`. `setQuery` already resets to the first page on any filter change.
- The fake's `GET /tasks` doesn't filter by date yet: add it to `readTaskListQuery` and the `/tasks` route in `test/fake-kanbi/fake-kanbi.ts`.

### 2026-11-30: implemented (agent)

- **Pickers:** four `q-input type="date"` fields labelled "Created from", "Created to", "Modified from" and "Modified to" (native date pickers, clearable).
- **Query shape:** `TaskListQuery` gains `createdFrom`, `createdTo`, `modifiedFrom` and `modifiedTo`, all camelCase like the existing `columnId`. The URL keys match the API (`created_from` and so on). The ticket 08 note suggested API key names for the fields as well; this keeps the interface's own convention. The URL holds the calendar days (`yyyy-MM-dd`). A day that isn't valid is ignored, like the other parameters.
- **Conversion:** `startOfDayUtc` and `endOfDayUtc` in `src/time.ts` (Luxon `startOf`/`endOf('day')` in the Timezone, then `toUTC()`). The days turn into instants only in `use-task-list.ts`.
- **Refetching:** the request is computed from the query and the Timezone, and the list refetches only when that request actually changes. So a Timezone change refetches when a date range is set, and does nothing otherwise. A side effect: opening a Task (which adds `task` to the URL) no longer refetches the list; the dialog's `changed` event still does.
- **Timezone not loaded:** a query with a date range waits for the Timezone. If loading it fails, the Task List shows "couldn't be loaded" with Retry, and Retry tries the Timezone again. Known nit: in that case `GET /settings` can be sent twice at start-up (once by MainLayout and once by the Task List), because `ensureSettings` doesn't share an in-flight load.
- **Fake:** `GET /tasks` filters on the four bounds, with each bound included. Assumed, since openapi.json types them as plain strings: a bound must be a datetime with an offset, or the fake answers 422. The fake records every `GET /tasks` query in `fakeKanbi.taskListQueries`, so the page tests can check the exact UTC bounds, as this ticket asks. Most of these tests also check the rows on screen.
- **Tests:** in New York, 3 Dec maps to 05:00Z through 04:59:59.999Z the next day. A range across the daylight-saving change on 8 Mar 2026 ends at 03:59:59.999Z. Also covered: open ends, restoring from a link (with times shown in the Timezone), clearing a date, Back, an invalid day in the URL, and the Retry when the Timezone fails to load.
- **Review:** the reviewer flagged Data Clumps for the four date fields, which could become a `DayRange { from, to }` type. This was left as is: it's a judgement call, and flat fields mirror the API and the URL. No check is made for a reversed range (`from` after `to`); the spec doesn't ask for one, and the list just comes back empty.
