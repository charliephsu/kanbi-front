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
