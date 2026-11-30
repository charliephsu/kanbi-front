# 05: Task dialog: view, edit, delete

**What to build:** Clicking a Task opens a dialog showing its title, description, Column, and created and modified times. There I can edit the title and description, or delete the Task after confirming. The open Task is in the URL, so a refresh or a shared link reopens it.

**Blocked by:** 01 (Walking skeleton: read-only Board)

**Status:** finished

- [x] Clicking a Task on the Board (or pressing Enter when it has focus) opens the Task dialog and adds `?task=<id>` to the URL. Closing the dialog removes it.
- [x] Loading `/?task=<id>` directly opens the dialog for that Task.
- [x] A `?task=` id that doesn't exist shows a "Task not found" toast and removes the parameter.
- [x] The dialog shows the title, description, Column name, and the created and modified timestamps. Timestamps show in UTC for now; ticket 07 switches them to the Timezone.
- [x] Saving sends only the fields that changed. Clearing the description sends `null`, and an empty title is blocked before sending.
- [x] Edits show on the Board immediately and roll back on failure, with field errors for a 422 and a toast otherwise.
- [x] Delete asks for confirmation. The Task then vanishes immediately and comes back with an error if the delete fails.
- [x] The dialog is a single component that ticket 08 can also open from the Task List.
- [x] The fake backend supports getting, editing (only the fields sent change, `null` clears the description, at least one field is required) and deleting a Task, re-numbering the Positions left behind.
- [x] Vitest page tests cover opening by click and by deep link, a missing Task, editing, clearing the description, deleting with confirmation and rollback for both edit and delete.

## Comments

### 2026-11-29: implemented (agent)

**What landed**

- **The URL.** `useOpenTask()` (`src/composables/use-open-task.ts`) owns `?task=<id>`:
  - `openTaskId` is null unless the value is a non-negative integer
  - `hasTaskParameter` is true whenever `?task=` is present
  - `openTask(id)` and `closeTask()` change the URL with `router.replace`, keeping any other query (ticket 08's Task List query survives).
- **Opening a Task.** `BoardTask`'s title is a native `<button>`, stretched over the whole Task, so a click anywhere or Enter on it opens the Task. A placeholder Task (still being created) has its button disabled (`isPlaceholder()` in the board store).
- **`TaskDialog.vue`** is one component, mounted by `BoardPage` and ready for `TaskListPage`.
  - It watches `?task=` and loads the Task with `GET /tasks/{id}`, so a deep link or the Task List works whether or not the Board holds the Task. While it loads, it shows "Loading Task…".
  - A 404, a 422 or a malformed id shows the "Task not found" toast and takes `?task=` out of the URL.
  - It shows the Title and Description fields, then a definition list of Column, Created and Modified. Timestamps come from `formatTimestamp(iso, timeZone)` in `src/time.ts` (`Intl`, en-GB, e.g. "5 Jan 2026, 09:30 UTC"), with `timeZone = 'UTC'` for now.
  - Close (×), Escape or a click on the backdrop closes it and clears `?task=`.
- **Save.**
  - It checks the fields with the shared Task rules (`src/task-fields.ts`, now used by the create form too).
  - It sends only the fields that differ from the server's last copy. An emptied description is sent as `null`, and nothing is sent when nothing changed.
  - `boardStore.editTask(id, changes)` is optimistic on the Board: it rolls back on failure and returns the server's Task, which the dialog then shows (a new Modified time). The dialog stays open after saving.
  - A 422 puts its messages under the fields, or in the form when it names neither field. Other errors go through `reportFailure`.
- **Delete.** "Delete" swaps the buttons for "Delete this Task?" with "Keep" and "Delete Task". Confirming closes the dialog. `boardStore.deleteTask(id)` takes the Task off the Board and re-numbers that Column's Positions. If the server refuses, the Task goes back where it was, and a toast shows (via `reportFailure`, or App.vue for `server`).

**Decisions**

- **The URL is changed with `replace`, not `push`, both to open and to close.** A push to open plus a replace to close would leave a history entry that reopens the dialog on Back. Two pushes would make Back reopen a closed Task. The URL still makes a refresh or a shared link work, which is what the ticket asks.
- **When DELETE answers 404, the Task stays off the Board** with the toast. It's already gone, so putting it back would show something the server doesn't hold.
- **If a delete fails, the Task comes back but the dialog stays closed.** The user can reopen it.
- **A malformed `?task=` (`abc`, `-1`) gives "Task not found" without asking the server.** So the UI never triggers FastAPI's `HTTPValidationError` on GET; it's handled anyway (a 422 there is treated as not found). The fake does return that shape, and its own test checks it.
- **A 422 that names no field shows inline in the dialog,** as in tickets 03 and 04.
- **The dialog reads the Column name from the Board store.** On the Task List, with no Board loaded, it would be blank. Ticket 08 has a note to load the Columns.

**Test tooling**

- **The fake** now has:
  - `GET`, `PATCH` and `DELETE /tasks/{task_id}`, with FastAPI's 422 for a non-numeric id
  - the `TaskEdit` rules: at least one field, title never `null`, extra fields rejected, `modified_at` moves on, `null` clears the description
  - delete re-numbering the Positions left behind
  - `fakeKanbi.tasksIn(columnId)` for assertions
- **Toasts no longer leak between tests.** `test/setup.ts` gives toasts a 300 ms timeout and waits for them to clear after each test, so every test starts with none. Repeated messages like "Task not found" are now safe to assert.
- **Harness:** `clickButton` also matches `aria-label`, for icon-only buttons such as "Close". `fieldError(within, label)` now lives in the harness and finds a field's message through `aria-errormessage`.
- **Dialogs** are teleported to `document.body`, so tests find them by `role="dialog"`. Quasar's hide is asynchronous, so wait for the dialog to go with `eventually`.

**Tests:** `test/task-dialog.test.ts` (18 tests) covers:

- opening by click, with details and the URL
- closing
- a deep link
- "Task not found" for a missing id and a malformed id
- a Task being created that can't be opened
- editing: a title edit, only changed fields sent, clearing the description, a blank title blocked, nothing sent when unchanged, the edit shown before the response, a 422 rollback with a field error, a 500 rollback with a toast
- deleting: Keep, confirming, a 500 rollback putting the Task back, a 404 leaving it off

`test/fake-kanbi.test.ts` gained 9 contract tests. 87 tests pass, plus `typecheck`, `lint` and `prettier --check`.

- Slices went red before green. The exceptions were the edit rollbacks, which `editTask` already handled, and the placeholder test, which first passed for the wrong reason before I tightened it. I checked the rollbacks (edit and delete) by breaking them on purpose.

**Review** (standards and spec, in parallel):

- **Fixed:** duplicated Task field rules (now in `src/task-fields.ts`); duplicated test helpers (`openFromBoard` at file scope, `fakeKanbi.tasksIn`); renamed the dialog's `deleteTask` to `confirmDelete`; `openTask`/`closeTask` now return `Promise<void>`.
- **Kept:**
  - the dialog's own `kind` check when loading (a load isn't a change, so `reportFailure` doesn't apply)
  - `Intl` for timestamps rather than a time zone library (no offset maths here; ticket 07 decides)
  - no test for Enter on the Task button (jsdom limit, as in ticket 03)
