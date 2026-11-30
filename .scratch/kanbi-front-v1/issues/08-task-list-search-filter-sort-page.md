# 08: Task List: search, Column filter, sort, paging

**What to build:** A Task List page shows every Task across all Columns in a table. I can search by text, filter to one Column, sort by clicking headers, and page through the results. The whole view is kept in the URL, so a refresh, the back button or a shared link restores it. Clicking a row opens the same Task dialog as on the Board.

**Blocked by:** 05 (Task dialog: view, edit, delete)

**Status:** finished

- [x] The `/tasks` page shows a table of Tasks with title, Column, and created and modified times.
- [x] Search is a labelled text field, debounced by 300 ms, that sends `q`.
- [x] A Column filter sends `column_id`.
- [x] Clicking a header sorts by created time, modified time, Column or title, and clicking again switches between ascending and descending. The default is modified time, descending.
- [x] 25 Tasks per page, with a page-size choice and page controls. The total number of matching Tasks is shown.
- [x] Search, Column, sort, order, offset and limit are read from and written to the URL query, which is the source of truth. A refresh and back/forward restore the view.
- [x] An empty-state message shows when nothing matches.
- [x] Clicking a row (or pressing Enter on it) opens the Task dialog with `?task=<id>`. Edits and deletes made there show in the table.
- [x] The fake backend does the Task List's search, Column filter, sorting and paging on the server side and returns `{items, total, offset, limit}`.
- [x] Vitest page tests cover the search debounce, the Column filter, each sort, paging, the total, the URL round trip and opening the dialog from a row.

## Comments

### 2026-11-29: note from ticket 05 (agent)

- Mount `<TaskDialog />` in `TaskListPage` and open rows with `useOpenTask().openTask(id)`. It keeps the rest of the query (`replace`), so the Task List's URL state survives.
- The dialog reads the Column name from `boardStore.board`, which the Task List page doesn't load. Load the Columns there (or have the dialog fetch the Board when it's missing), or the Column fact shows blank.
- `boardStore.editTask` and `deleteTask` work for Tasks that aren't on the Board. To keep the Task List accurate (US 56), refetch the page after a dialog change, or update the row from the returned Task.

### 2026-11-29: note from ticket 07 (agent)

- Show every timestamp with `useTimezone().formatInTimezone(iso)`. It re-renders when the Timezone changes.
- A test that changes the Timezone while the Task List is on screen would close ticket 07's gap: no test yet shows a timestamp re-rendering in place.

### 2026-11-29: implemented (agent)

**What landed**

- **The URL.** `useTaskListQuery()` (`src/composables/use-task-list-query.ts`) reads the view from the URL query, which is the source of truth, and writes it back.
  - The keys match the API's: `q`, `column_id`, `sort`, `order`, `offset`, `limit`.
  - Defaults stay out of the URL: modified, newest first, 25 a page.
  - Bad values fall back to the defaults.
  - `setQuery()` **pushes** a history entry, so Back and Forward step through views. Any change other than the page itself starts again from the first page; that rule lives here only.
  - It keeps other parameters, such as `task`.
- **Loading.** `useTaskList(query)` (`src/composables/use-task-list.ts`) fetches `GET /tasks` whenever the query changes, and only the newest response is kept. A failure sets `loadFailed` and goes through `reportFailure`: a 404 or 422 is toasted here; 401, network and server errors are handled app-wide.
- **The page.** `TaskListPage.vue`:
  - **Search:** a field labelled "Search", searching 300 ms after the last keystroke. Back and Forward put the URL's search back in the field.
  - **Column filter:** a select labelled "Column", with "Every Column" and each Column.
  - **Total:** "N Tasks".
  - **The `q-table`:** server-side, with `binary-state-sort`, sortable headers for Title, Column, Created and Modified, and the page sizes 10, 25, 50 and 100 ("Tasks per page"). Timestamps use `formatInTimezone`.
  - **Empty state:** "No Tasks match", or "The Task List couldn't be loaded" with Retry after a failure.
  - **Rows:** focusable `q-tr`s; a click or Enter calls `openTask(id)`, which keeps the view in the URL.
  - **The dialog:** `<TaskDialog @changed="refresh" />`. The dialog now emits `changed` after a save or a delete succeeds.
  - **Column names:** the page loads the Board if it isn't held yet. This also fixes the dialog's blank Column on this page (ticket 05's note).
- **`boardStore.columns`** is a new getter, used by the Task List and `BoardTask`.

**Decisions**

- **Quasar quirk:** `q-table` treats `pagination` as controlled only when an `update:pagination` listener exists; otherwise it keeps a stale copy and sorting toggles wrongly. The page attaches a no-op `keepPaginationControlled` with a comment.
- **A delete that empties the last page:** `q-table` notices its page is past the last one and asks for the last page itself. A test guards this.
- **Two fake behaviours the API doesn't document:**
  - how a `column` sort breaks ties (by Board order, then Position)
  - ties for the other sorts break by id
- **The ticket 07 gap stays open:** nothing shows a timestamp and the Timezone picker at once, so a timestamp re-rendering in place is still untested. The Task List's timestamps use the same reactive `formatInTimezone`.

**Test tooling**

- **The fake's `GET /tasks`:**
  - `q` searches title and description, ignoring case
  - `column_id` can be repeated
  - `sort`, `order`, `offset` and `limit` use the API's defaults (modified_at, desc, 0, 50) and limits (1–100), with 422s for bad values
  - it returns `{items, total, offset, limit}`
  
  Its contract tests are in `test/fake-kanbi.test.ts`.
- **`test/task-list.test.ts`** reads the Task List as a user would: `thead th` labels, with the sort icon's ligature text stripped by `headerLabel`, and `tbody tr` cells.
- **Quasar select gotcha:** a `q-select`'s `aria-label` sits on a combobox `<input>` whose `value` is the chosen option. Click it to open the options, which have `role="option"`.

**Tests:** `test/task-list.test.ts` (20 tests) covers:

- the rows and the total
- the Column filter and back
- each sort both ways (the default Modified to ascending and back)
- paging and the total
- restoring the page and page size from a link
- stepping back after a delete empties the page
- the page size resetting to the first page; a new search resetting to the first page
- the debounce: nothing changes after 200 ms, and the search happens after 300 ms (checked by setting the delay to 0, which the test catches)
- the empty state
- a failed load, toasted with Retry
- restoring a whole view from a link
- Back and Forward
- opening a row by click and by Enter
- an edit, and a delete, made in the dialog showing in the Task List

The fake gained 16 contract tests. 155 tests pass, plus `typecheck`, `lint` and `prettier --check`.

**Review** (standards and spec, in parallel):

- **Fixed:**
  - 404s and 422s hidden on load, behind a wrong "handled app-wide" comment
  - the "first page" rule in three places (now in `setQuery`)
  - hand-written sort and order types (now the generated `Schemas['TaskSort']` and `Schemas['SortOrder']`, in the app and the fake)
  - the URL key `column` (now `column_id`, matching the API)
  - glossary wording ("lists", "table") and names (`taskListHeaders`, `keepPaginationControlled`, `TaskListResult`, `wholeNumber`)
  - a duplicated header helper in the tests
  - repeated `board?.columns ?? []` (now `boardStore.columns`)
  - unused exports
  - Modified sorting back to descending, and offset and limit restored from a link, now tested
- **Kept:** the page sizes 10/25/50/100. The spec asks for "a page-size choice", and anything else in the URL falls back to 25.
