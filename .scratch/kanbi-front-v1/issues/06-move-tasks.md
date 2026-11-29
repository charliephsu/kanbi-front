# 06: Move Tasks: drag-and-drop and "Move to…"

**What to build:** I can drag a Task to an exact spot in another Column, or up and down within its own Column, including on a touch screen. Without dragging, I can use each Task's "Move to…" menu to send it to the bottom of any Column. Moves show immediately, match the server's Positions afterwards, and are undone with a message if they fail.

**Blocked by:** 01 (Walking skeleton: read-only Board)

**Status:** ready-for-agent

- [ ] The Columns are connected with `vue-draggable-plus` as one shared group. Dropping a Task makes one Move with the target Column and the dropped Position. Reordering within a Column is a Move to the same Column.
- [ ] Dragging works with touch.
- [ ] Each Task has a "Move to…" menu, operable by keyboard, listing every Column. Choosing one Moves the Task to the bottom of that Column through the same store action.
- [ ] A Move updates the Board immediately. After the server responds, Positions in the source and target Columns are re-numbered to match the server, with no full refetch.
- [ ] A failed Move puts the Task back in its original Column and Position and shows a toast with `detail`.
- [ ] The fake backend applies the API's Move rules: it re-numbers Positions in both Columns, and a missing Position or one at or past the end goes to the bottom.
- [ ] Vitest page tests cover a Move between Columns to an exact Position, reordering within a Column, a Move by menu and rollback on failure. Drags are simulated by firing the sortable component's events; the library is not mocked.
