# 06: Move Tasks: drag-and-drop and "Move to…"

**What to build:** I can drag a Task to an exact spot in another Column, or up and down within its own Column, including on a touch screen. Without dragging, I can use each Task's "Move to…" menu to send it to the bottom of any Column. Moves show immediately, match the server's Positions afterwards, and are undone with a message if they fail.

**Blocked by:** 01 (Walking skeleton: read-only Board)

**Status:** finished

- [x] The Columns are connected with `vue-draggable-plus` as one shared group. Dropping a Task makes one Move with the target Column and the dropped Position. Reordering within a Column is a Move to the same Column.
- [ ] Dragging works with touch. *(Set up, but not verified on a touch device: see Comments.)*
- [x] Each Task has a "Move to…" menu, operable by keyboard, listing every Column. Choosing one Moves the Task to the bottom of that Column through the same store action.
- [x] A Move updates the Board immediately. After the server responds, Positions in the source and target Columns are re-numbered to match the server, with no full refetch.
- [x] A failed Move puts the Task back in its original Column and Position and shows a toast with `detail`.
- [x] The fake backend applies the API's Move rules: it re-numbers Positions in both Columns, and a missing Position or one at or past the end goes to the bottom.
- [x] Vitest page tests cover a Move between Columns to an exact Position, reordering within a Column, a Move by menu and rollback on failure. Drags are simulated by firing the sortable component's events; the library is not mocked.

## Comments

### 2026-11-29: implemented (agent)

**What landed**

- **Drag-and-drop.** `vue-draggable-plus` 0.6.1 is a new dependency. Each `BoardColumn` wraps its Tasks in a `VueDraggable` with `group="tasks"`, so every Column shares one group.
  - The component is bound one way, with `:model-value="column.tasks"`. Its `update:modelValue` is ignored, so the library never changes the store. It puts the dragged DOM node back itself, and the `end` event (`onDrop`) turns the drop into one Move: the target Column comes from `data-column-id` on `event.to`, and the Position is `event.newDraggableIndex`.
  - Reordering is a Move to the same Column. A drop back where the Task started sends nothing.
  - Placeholder Tasks (still being created) are excluded from dragging (`draggable="[data-task-id]:not([data-placeholder])"`), and their Move button is disabled.
  - An empty Column has a 48px drop area.
- **Touch.** SortableJS handles touch itself. `delay: 150` with `delayOnTouchOnly` means a drag on a touch screen starts after a short hold, so a quick swipe still scrolls the Board. **Not verified on a real device:** jsdom can't drag, so please check it on a tablet or in the browser's touch emulation.
- **The "Move to…" menu.** Each Task has an icon button named "Move <title> to…". It opens a `q-menu` with `role="menu"` and an item (`role="menuitem"`) for every Column. Choosing one sends the Task to the bottom of that Column through the same `moveTask`. Quasar's menu and items are keyboard-operable.
- **The store.** `boardStore.moveTask(taskId, toColumnId, position?)`:
  - places the Task at once with `placeTask`, re-numbering every Column it touched
  - sends `position` only when given
  - then places the server's returned Task at its returned Position and re-numbers, with no refetch
  - on failure it puts **only that Task** back at its old Column and Position, so another change made meanwhile is left alone, and rethrows
- **Failures** go through `reportFailure(cause)`. `onValidation` is now optional, and defaults to a toast with `detail`; the Task dialog's delete uses the default too.

**Decisions**

- **No request for a drop back where the Task started.** The spec's "a drop produces one Move" covers real Moves; a no-op drop would only bump `modified_at`.
- **Two fake behaviours the API doesn't document:**
  - an unknown `column_id` gets a 422 on `column_id` (`columnNotFound()`, shared with create)
  - a Move advances `modified_at`
- **Known edge, not handled:** the drop Position counts saved Tasks only. If a placeholder isn't at the bottom of the target Column, the Board places the Task one spot off until the server answers, and then corrects itself.

**Test tooling**

- **The fake's `POST /tasks/{task_id}/move`:** `column_id` is required; `position` is an integer ≥ 0 or `null`; a missing, `null` or too-large Position goes to the bottom; Positions are re-numbered in both Columns. `FieldRule` gained `minimum`.
- **`dragTask(wrapper, title, columnName, position)`** in `test/task-move.test.ts` fires the sortable component's `end` event, as the spec says. It passes the real Task element as `item` and the real source and target sortable elements as `from` and `to`. The library isn't mocked, but its own `onAdd`/`onRemove` DOM handling isn't exercised.
- **Overlapping requests:** hold a response with a one-off MSW handler (`{ once: true }`) that awaits a promise the test resolves. `flushPromises` alone lets responses land in order.

**Tests:** `test/task-move.test.ts` (10 tests) covers:

- dragging: to an exact Position in another Column; into an empty Column; reordering within a Column; a drop where it started sending nothing; a rollback with a toast
- the menu: listing every Column; a Move to the bottom
- a menu rollback with a toast
- the server's Position taken as final
- a failed Move undoing only itself while a later Move survives

`test/fake-kanbi.test.ts` gained 8 Move contract tests. 105 tests pass, plus `typecheck`, `lint` and `prettier --check`.

- Installing the library needed the user (the agent's permission settings refused `npm install`). Until then, the menu, store and fake were built and tested first.

**Review** (standards and spec, in parallel):

- **Fixed:**
  - a failed Move restored whole snapshots of both Columns, wiping a later Move or create. I added a test with overlapping requests that failed first, then fixed it.
  - glossary wording ("list") in a comment and in the tests
  - `dragTask` now takes a Column name, like the other helpers
  - the duplicated "422 → toast" lambda (now `reportFailure`'s default)
  - the duplicated Column-not-found 422 and the naming in the fake's Move
  - the stale ticket note
- **Kept:**
  - `(taskId, toColumnId, position?)` rather than a type
  - array words like `index` in `placeTask` (they're array positions, not domain words)
