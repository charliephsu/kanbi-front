# Spec: Kanbi front v1

Status: ready-for-agent

## Problem Statement

I have a running Kanbi API that holds my Board, its Columns and their Tasks, but I have no way to use it other than raw HTTP calls. I want a web app where I can see my Board at a glance, add and edit Tasks, Move them between Columns as work progresses, and search across all my Tasks. Times should be shown in my own Timezone rather than UTC.

## Solution

A Quasar single-page app that talks directly to the Kanbi API. It has three screens:

- **Board:** every Column side by side, each with its Tasks in Position order. I can drag Tasks between and within Columns (or use a "Move to…" menu), add Tasks at the bottom of a Column, rename Columns inline, and open any Task in a dialog to edit or delete it.
- **Task List:** a searchable, filterable, sortable, paged table of every Task. Its state lives in the URL, and any row opens the same Task dialog.
- **Settings:** where I pick my Timezone. Every date and time in the app is shown, and interpreted, in that Timezone.

The app is set up through `.env` (API base URL and API key). Changes show on screen immediately and roll back with a clear message if the server rejects them.

## User Stories

### Configuration and startup

1. As the user, I want to set the API base URL in `.env`, so that I can point the app at whichever Kanbi server I run.
2. As the user, I want to set the API key in `.env`, so that I never have to type it into the app.
3. As the user, I want the dev server and build to stop immediately with a clear message when the API key is missing, so that I don't end up with an app that can't do anything.
4. As the user, I want a committed `.env.example` with placeholder values, so that I know which settings to provide.
5. As the user, I want `.env` kept out of git, so that my API key is never committed.
6. As a developer, I want the dev server to proxy API calls to the configured backend, so that I don't hit CORS problems during local development.
7. As the user, I want a full-page error saying the API key in `.env` was rejected, with a Retry button, when the server answers 401, so that I know exactly what to fix.
8. As the user, I want a "Can't reach the server" message with Retry when the backend is down, so that I can tell a network problem from a bad key.

### Board

9. As the user, I want to see my Board's name and all its Columns side by side when I open the app, so that I can take in my work at a glance.
10. As the user, I want Columns shown in the order the server gives them, so that the layout matches my workflow stages.
11. As the user, I want the app to show however many Columns the server has (not a fixed three), so that it keeps working if the backend's Columns change.
12. As the user, I want each Column's Tasks shown in Position order from top to bottom, so that the order I set is kept.
13. As the user, I want each Task to show its title and the first two lines of its description, faded and cut short, so that I can recognise it without opening it.
14. As the user, I want descriptions shown as plain text with my line breaks kept, so that what I typed is what I see.
15. As the user, I want an empty state saying "This server has no Board yet", with Retry, when the server has no Board, so that I'm not shown a confusing error.
16. As the user, I want the Board to refresh when I come back to the browser tab, so that I see changes made elsewhere.
17. As the user, I want a loading indicator while the Board is fetched, so that I know the app is working.

### Columns

18. As the user, I want to rename a Column by clicking its header and typing, so that I can name my workflow stages.
19. As the user, I want to confirm a rename with Enter or by clicking away, and cancel it with Escape, so that renaming feels natural.
20. As the user, I want to be stopped from saving an empty Column name or one over 50 characters, with the reason shown, so that I don't send something the server will reject.
21. As the user, I want a rejected rename to put the old name back and tell me why, so that the Board never shows a name the server doesn't hold.

### Creating Tasks

22. As the user, I want an "add" button at the bottom of each Column, so that I can create a Task right where it belongs.
23. As the user, I want to enter a title (required, up to 200 characters) and an optional description (up to 10,000 characters) for a new Task, so that I can record the work.
24. As the user, I want the new Task to appear at the bottom of the Column straight away, so that the app feels instant.
25. As the user, I want a failed create to remove the placeholder Task and show the server's reason, so that I'm never misled about what was saved.
26. As the user, I want field errors from the server shown next to the right field, so that I know exactly what to correct.

### Editing and deleting Tasks

27. As the user, I want to click a Task to open a dialog with its title, description, Column and its created and modified times, so that I can see and change its details.
28. As the user, I want the open Task to be in the URL, so that I can refresh or share a link and land on the same Task.
29. As the user, I want to edit a Task's title and description in the dialog and save, so that I can keep it accurate.
30. As the user, I want to clear a Task's description completely, so that I can remove details that no longer apply.
31. As the user, I want to be stopped from saving an empty title, so that every Task stays identifiable.
32. As the user, I want edits to show on the Board immediately and roll back with a message if they fail, so that the UI is fast and honest.
33. As the user, I want to delete a Task from the dialog after confirming, so that I don't delete things by accident.
34. As the user, I want a deleted Task to vanish immediately and come back with a message if the delete fails, so that I always see the truth.
35. As the user, I want a "Task not found" message when a Task link points to a Task that no longer exists, so that I understand why nothing opened.

### Moving Tasks

36. As the user, I want to drag a Task to another Column, so that I can show progress on my work.
37. As the user, I want to drag a Task up or down within its Column, so that I can set its priority.
38. As the user, I want to drop a Task at an exact spot in another Column, so that it lands where I want it, not just at the bottom.
39. As the user, I want a "Move to…" menu on each Task, listing every Column, so that I can Move Tasks with a keyboard or on a touch screen without dragging.
40. As the user, I want a moved Task to appear in its new place immediately, so that dragging feels smooth.
41. As the user, I want a failed Move to put the Task back where it was and tell me why, so that the Board never shows a state the server doesn't hold.
42. As the user, I want Positions on the Board to match the server's after a Move, so that my order survives a refresh.
43. As the user, I want drag-and-drop to work on touch devices, so that I can use the Board on a tablet.

### Task List

44. As the user, I want a Task List page with every Task across all Columns in a table, so that I can find work without scanning the Board.
45. As the user, I want to search Tasks by text, with results updating as I type (after a short pause), so that I find things quickly without flooding the server.
46. As the user, I want to filter the Task List to one Column, so that I can focus on one stage.
47. As the user, I want to filter by a range of created dates, so that I can find work started in a given period.
48. As the user, I want to filter by a range of modified dates, so that I can find recently touched work.
49. As the user, I want a date range to cover whole days in my Timezone, from the start of the first day to the end of the last, so that "created on 3 Dec" means 3 Dec where I live.
50. As the user, I want to sort by created time, modified time, Column or title by clicking column headers, and to switch between ascending and descending, so that I can order the Task List how I need.
51. As the user, I want the Task List sorted by most recently modified first by default, so that current work comes first.
52. As the user, I want 25 Tasks per page with a page-size choice, and to move between pages, so that large lists stay manageable.
53. As the user, I want to see the total number of matching Tasks, so that I know how much matched my filters.
54. As the user, I want the search, filters, sort and page all kept in the URL, so that a refresh, the back button or a shared link keeps my view.
55. As the user, I want to click a Task List row to open the same Task dialog as on the Board, so that editing works the same everywhere.
56. As the user, I want changes made in the dialog to show in the Task List, so that it stays accurate.
57. As the user, I want an empty-state message when no Tasks match, so that I know the filters worked and simply found nothing.

### Settings and Timezone

58. As the user, I want a Settings page showing my current Timezone as stored on the server, so that I know what the app is using.
59. As the user, I want to pick my Timezone from a searchable list of all IANA time zones, so that I can find mine quickly.
60. As the user, I want every timestamp in the app shown in my Timezone, so that times make sense to me.
61. As the user, I want every timestamp to update immediately when I change my Timezone, with no reload, so that the change feels immediate.
62. As the user, I want a failed Timezone change to show the old value again and tell me why, so that I'm never unsure which Timezone is in effect.

### Navigation, errors and accessibility

63. As the user, I want navigation between Board, Task List and Settings, so that I can move around the app.
64. As the user, I want unexpected server errors shown as a toast with the server's message, so that I know something went wrong and why.
65. As a keyboard user, I want visible focus on every interactive element, so that I always know where I am.
66. As a keyboard user, I want to reach and operate every feature (including Moving Tasks) without a mouse, so that the app is usable without dragging.
67. As a screen-reader user, I want every form field labelled, so that I know what each input is for.
68. As the user, I want the app to follow my system's light or dark setting, so that it matches the rest of my desktop.

## Implementation Decisions

### Stack and setup

- Quasar single-page app on Vite, with Vue 3 `<script setup>`, TypeScript in strict mode, Pinia for state and npm as the package manager.
- ESLint and Prettier with Quasar's defaults, and `vue-tsc` type-checking as part of the build.
- Quasar's dark mode is set to `auto`, following the system, with no toggle.

### Configuration (see ADR-0001)

- Two settings: `API_BASE_URL` (default `http://localhost:8000`) and `API_KEY`. Both are read from `.env` and passed into the app through Quasar's build-time env config.
- The API key is embedded in the built bundle. This is a deliberate, accepted risk for a personal or trusted-network tool (ADR-0001). There is no Connect screen and no Disconnect.
- A missing `API_KEY` fails the dev server and the build with a clear message.
- In development, the Quasar dev server proxies `/api` to `API_BASE_URL`.
- `.env` is git-ignored, and `.env.example` is committed with placeholder values.

### API client module

- TypeScript types are generated from the repo's `openapi.json` with `openapi-typescript`, and an npm script regenerates them.
- One typed client, built on `openapi-fetch`, adds the `X-API-Key` header to every request.
- The client turns every failure into one app error shape with these kinds:
  - `unauthorized` (401)
  - `not-found` (404)
  - `validation` (422)
  - `network` (no response)
  - `server` (anything else)

  Each error carries the server's `detail` plus a list of field errors (`loc`, `msg`).
- Most 422 responses use the API's `ErrorResponse` shape (`detail` plus `errors[]`). Two endpoints, `GET /tasks/{id}` and `DELETE /tasks/{id}`, return FastAPI's `HTTPValidationError` instead (`detail` is an array). The client handles both shapes.

### Stores (Pinia)

- **Board store:** holds the Board with its Columns and their Tasks.
  - It fetches the Board, renames Columns, and creates, edits, deletes and Moves Tasks.
  - Every change is applied **optimistically**: it updates local state, sends the request, swaps in the server's response, and on failure restores the saved state and raises the error.
  - After a successful Move, Positions in the affected Columns are taken from the server, by applying the returned Task and re-numbering locally the same way the API does. There's no full refetch.
  - The store refetches when the browser tab becomes visible again.
- **Task List store**, or route-driven state: the query (search text, Column, created and modified date ranges, sort, order, offset, limit) is **read from and written to the URL query**, and the URL is the source of truth. Search is debounced by 300 ms.
- **Settings store:** holds the Timezone from `GET /settings`, and changes it through `PATCH /settings`, optimistically with rollback.
- **Session state:** whether the app is in the "API key rejected" state or the "server unreachable" state. Any 401 switches the app to the full-page key error. Retry clears the state and refetches.

### Routes

- `/` is the Board.
- `/tasks` is the Task List, with its query in the URL query string.
- `/settings` is the Settings page.
- On `/` and `/tasks`, a `?task=<id>` query parameter opens the Task dialog. If the Task doesn't exist, the app shows a "Task not found" toast and removes the parameter.

### Time handling

- The API sends and receives UTC timestamps with explicit offsets. The UI always shows them in the Settings Timezone, never the browser's.
- A date-range filter picks calendar days in the Timezone. `from` becomes 00:00:00.000 on the start day and `to` becomes 23:59:59.999 on the end day, both converted to UTC (with daylight saving handled correctly) before they're sent.
- The Timezone picker lists every IANA zone the runtime supports (from `Intl.supportedValuesOf('timeZone')`) and is searchable.
- Use a library that understands time zones, such as date-fns with date-fns-tz or Luxon, chosen by the implementer. Don't hand-roll the offset maths.

### Board interactions

- Drag-and-drop uses `vue-draggable-plus` (SortableJS), with one sortable group shared across all Columns.
  - A drop produces one Move: the target Column and the new Position within it.
  - Reordering within a Column is a Move to the same Column.
- Each Task on the Board has a "Move to…" menu listing every Column. Choosing one Moves the Task to the bottom of that Column, using the same store action as dragging.
- Column rename is inline on the header. Enter or blur saves, and Escape cancels. The name must be 1–50 characters, checked on the client before sending.
- Task creation is a form at the bottom of each Column. The title is required (1–200 characters), the description optional (up to 10,000 characters), and `column_id` is that Column.
- On the Board, each Task shows its title and a two-line, faded, truncated preview of the plain-text description.

### Task dialog

- One dialog component, used on both the Board and the Task List.
- It shows and edits the title and description, and shows the Column and the created and modified timestamps in the Timezone.
- Save sends only the fields that changed. Clearing the description sends `null`, and the title can never be sent as `null`.
- Delete needs a confirmation step.
- A 422 field error is shown on the field it names. Other errors show a toast with `detail`.

### API contract notes (from `openapi.json`)

- `GET /board` returns the single Board: `id`, `name`, and `columns[]` with `id`, `name`, `order_index` and `tasks[]`. A 404 means the server has no Board, which shows the "no Board yet" empty state with Retry.
- `PATCH /columns/{id}` accepts only `name`.
- `POST /tasks` accepts `title`, `description` and `column_id`. Without a `column_id`, the Task goes into the first Column.
- `PATCH /tasks/{id}` changes only the fields sent, and at least one field must be sent.
- `POST /tasks/{id}/move` takes `column_id` and an optional `position`. A missing `position`, or one at or past the end of the Column, puts the Task at the bottom.
- `GET /tasks` takes these query parameters:
  - `column_id` and `q`
  - `created_from`, `created_to`, `modified_from` and `modified_to`
  - `sort`, one of `created_at`, `modified_at`, `column` or `title`
  - `order`, either `asc` or `desc`
  - `offset` and `limit`

  It returns `{items, total, offset, limit}`.
- `GET /settings` and `PATCH /settings` work with `{timezone}`.

## Testing Decisions

- **One seam: the HTTP boundary.** Tests never mock stores, the API client, the router or helper functions. They mount real pages with the real router, Pinia and API client, drive them the way a user would, and check what's on screen and what the backend ends up holding.
- **Fake Kanbi backend:** an in-memory fake built on MSW and typed with the generated OpenAPI types. It holds one Board with Columns and Tasks and applies the API's real rules:
  - It creates a Task in the first Column when no Column is given.
  - It re-numbers Positions on a Move and puts a Task at the bottom when `position` is missing or too large.
  - It changes only the fields sent on an edit, and `null` clears the description.
  - It does the Task List's filtering, search, sorting and paging on the server side.
  - It returns 401 for a missing or wrong `X-API-Key`.
  - It stores the Timezone.

  Tests can set its state directly and make it fail on demand: a 401, a 404 Board, a 422 with field errors, a 500, or a network error.
- **What a good test does:** it checks behaviour that can be seen from outside, such as "after dragging Task A to Done at Position 0, the Board shows A at the top of Done, and the fake holds A in Done at Position 0". It also covers rollback, such as "when the Move fails, A is back in its original place and a toast shows the server's detail". Tests never check component internals, store shapes or what a mock was called with.
- **Pages tested with Vitest and Vue Test Utils:**
  - **Board:** loading, the no-Board empty state, Column rename and its validation, Task creation, the Task preview, Moves by drag and by menu, and rollback when any change fails.
  - **Task dialog:** editing, clearing the description, deleting after confirmation, field errors, and a deep link to a missing Task.
  - **Task List:** search debounce, each filter, date ranges converted in a non-UTC Timezone (including across a daylight-saving change), sorting, paging, and a round trip through the URL query.
  - **Settings:** loading, changing the Timezone with immediate re-rendering of timestamps, and rollback on failure.
  - **App shell:** the full-page error for a rejected key with Retry, and the server-unreachable state.
- **Drag-and-drop in tests:** drags are simulated by firing the sortable component's change/end event with the source and target. The library itself is not mocked.
- **Playwright smoke test:** runs the app in a real browser, with every API request answered by the same MSW fake (through Playwright's request routing). It loads the Board, creates a Task and Moves it to another Column.
- **Prior art:** none, since the repo has no app code yet. The fake backend and page-mounting helpers set the pattern for later tests.

## Out of Scope

- Any backend code. The Kanbi API is an external service.
- Keeping the API key secret, through a proxy, SSR or a Connect screen (see ADR-0001).
- Creating, deleting or reordering Columns, which the API doesn't support.
- Multiple Boards, accounts, users and permissions.
- Task fields beyond title and description, such as assignees, labels, due dates or attachments.
- Markdown or rich text in descriptions.
- Real-time sync between clients, beyond refetching when the tab regains focus.
- Offline support and PWA mode.
- Translations: English only.
- A dark-mode toggle (the app only follows the system setting).

## Further Notes

- The domain words come from `GLOSSARY.md`: Board, Column, Task, Position, Move, Task List and Timezone. Use them in the UI copy, code names and tests, and avoid "card", "list", "lane" and "ticket".
- ADR-0001 records why the API key ships in the bundle. Revisit it before any public deployment.
- `openapi.json` in the repo is the contract. If the backend changes, update it and regenerate the types.
