# 08: Task List: search, Column filter, sort, paging

**What to build:** A Task List page shows every Task across all Columns in a table. I can search by text, filter to one Column, sort by clicking headers, and page through the results. The whole view is kept in the URL, so a refresh, the back button or a shared link restores it. Clicking a row opens the same Task dialog as on the Board.

**Blocked by:** 05 (Task dialog: view, edit, delete)

**Status:** ready-for-agent

- [ ] The `/tasks` page shows a table of Tasks with title, Column, and created and modified times.
- [ ] Search is a labelled text field, debounced by 300 ms, that sends `q`.
- [ ] A Column filter sends `column_id`.
- [ ] Clicking a header sorts by created time, modified time, Column or title, and clicking again switches between ascending and descending. The default is modified time, descending.
- [ ] 25 Tasks per page, with a page-size choice and page controls. The total number of matching Tasks is shown.
- [ ] Search, Column, sort, order, offset and limit are read from and written to the URL query, which is the source of truth. A refresh and back/forward restore the view.
- [ ] An empty-state message shows when nothing matches.
- [ ] Clicking a row (or pressing Enter on it) opens the Task dialog with `?task=<id>`. Edits and deletes made there show in the table.
- [ ] The fake backend does the Task List's search, Column filter, sorting and paging on the server side and returns `{items, total, offset, limit}`.
- [ ] Vitest page tests cover the search debounce, the Column filter, each sort, paging, the total, the URL round trip and opening the dialog from a row.

## Comments

### 2026-11-29: note from ticket 05 (agent)

- Mount `<TaskDialog />` in `TaskListPage` and open rows with `useOpenTask().openTask(id)`. It keeps the rest of the query (`replace`), so the Task List's URL state survives.
- The dialog reads the Column name from `boardStore.board`, which the Task List page doesn't load. Load the Columns there (or have the dialog fetch the Board when it's missing), or the Column fact shows blank.
- `boardStore.editTask` and `deleteTask` work for Tasks that aren't on the Board. To keep the Task List accurate (US 56), refetch the page after a dialog change, or update the row from the returned Task.

### 2026-11-29: note from ticket 07 (agent)

- Show every timestamp with `useTimezone().formatInTimezone(iso)`. It re-renders when the Timezone changes.
- A test that changes the Timezone while the Task List is on screen would close ticket 07's gap: no test yet shows a timestamp re-rendering in place.
