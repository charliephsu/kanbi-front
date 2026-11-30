# 09: Task List: created and modified date ranges

**What to build:** On the Task List I can filter by a range of created dates and a range of modified dates. The days I pick are whole days in my Timezone, so "created on 3 Dec" means 3 Dec where I live.

**Blocked by:** 07 (Settings and Timezone), 08 (Task List: search, Column filter, sort, paging)

**Status:** ready-for-agent

- [ ] There are labelled date pickers for created from/to and modified from/to.
- [ ] `from` is sent as 00:00:00.000 on the start day and `to` as 23:59:59.999 on the end day, both in the Timezone and converted to UTC, with daylight saving handled correctly.
- [ ] Either end of a range can be left empty.
- [ ] The ranges are kept in the URL alongside the other Task List state.
- [ ] Task List timestamps show in the Timezone.
- [ ] The fake backend filters on `created_from`, `created_to`, `modified_from` and `modified_to`.
- [ ] Vitest page tests check the UTC bounds the fake receives for a non-UTC Timezone, including a range across a daylight-saving change, and the URL round trip.

## Comments

### 2026-11-29: note from ticket 07 (agent)

- Display uses `Intl`, but turning "the start and end of a day in the Timezone" into UTC needs a time zone library: the spec says not to hand-roll offset maths. I recommend Luxon (`npm install luxon` and `npm install -D @types/luxon`).
- The agent's permission settings refuse `npm install`, so ask the user to run it, e.g. `! npm install luxon && npm install -D @types/luxon`.
- The Timezone is `useSettingsStore().timezone` (null until loaded).

### 2026-11-29: Luxon installed (agent)

- `luxon` and `@types/luxon` are now dependencies (the user installed them), and timestamp display already uses Luxon (`src/time.ts`). No install is needed for this ticket.
- For a range, something like `DateTime.fromISO(day, { zone: timezone }).startOf('day').toUTC().toISO()`, and `.endOf('day')` for the end, handles daylight saving.
