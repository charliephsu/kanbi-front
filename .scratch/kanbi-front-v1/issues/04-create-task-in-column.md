# 04: Create a Task in a Column

**What to build:** At the bottom of each Column I can add a Task with a title and an optional description. It appears straight away at the bottom of that Column. If the server rejects it, it disappears again and I'm told why.

**Blocked by:** 01 (Walking skeleton: read-only Board)

**Status:** finished

- [x] Each Column has an "add" button at the bottom that opens a small form with labelled fields: title (required, 1–200 characters) and description (optional, up to 10,000 characters, plain text).
- [x] Length limits and a missing title are caught before sending.
- [x] Submitting adds the Task at the bottom of that Column immediately, then swaps in the server's Task.
- [x] A failed create removes the placeholder Task and shows the error: field errors next to their fields for a 422, a toast with `detail` otherwise.
- [x] The fake backend creates Tasks with the API's rules: the Task goes into the given Column, or the first Column when none is given, at the bottom Position, with created and modified timestamps.
- [x] Vitest page tests cover a successful create, validation, rollback on failure and field errors.

## Comments

### 2026-11-29: implemented (agent)

**What landed**

- **The form.** `src/components/NewTaskForm.vue` sits at the bottom of each Column (in `BoardColumn`). An "Add a Task" button opens a form with labelled fields: Title (`q-input`) and Description (a textarea that grows as you type), plus "Add Task" and "Cancel".
  - Submitting empties and closes the form, and focus goes back to "Add a Task".
  - Cancel discards what was typed and refocuses the button.
- **Client checks.** A blank or spaces-only title gives "Enter a title". A title over 200 characters, or a description over 10,000, gives "Use N characters or fewer (this is M)". Characters are counted in code points, as the server does. The shared helpers are in `src/text-rules.ts`, which the Column name now uses too.
  - An empty description is sent as `null`.
- **The store.** `boardStore.createTask(columnId, { title, description })` adds a placeholder Task with a negative id at the bottom of the Column straight away. When the server answers, it swaps in the server's Task. On failure it removes the placeholder and rethrows. `replaceTask` and `removeTask` look the Column up again, in case a refetch replaced the Board meanwhile.
- **`reportFailure(cause, { onValidation })`** in `src/notify.ts` is the one way a component reports a failed change:
  - a 422 goes to `onValidation`
  - a 404 becomes a toast
  - everything else is left to App.vue (`server` is toasted there; 401 and network go to the session screens)
  
  The Column rename uses it too. **Later tickets (05, 06, 07) should use it.**

**Decisions**

- **On a 422 the form reopens with what was typed**, and each server message (`title`, `description`) shows under its field. This matches the Column rename.
  - A 422 that names neither field, such as an unknown `column_id`, shows its message inside the form, not as a toast. I read "a toast with `detail` otherwise" as covering errors other than 422.
  - If the user already reopened the form for another Task while the first was in flight, their new draft is kept and the reasons show above it: `"Admin" was not added: …`.
- **An invented API rule in the fake.** It answers an unknown `column_id` with a 422 on `body.column_id` ("Column not found"). openapi.json doesn't say what the real API does here. If it turns out to be a 404, `reportFailure` toasts it, which is still fine.

**Test tooling**

- **The fake's `POST /tasks`:**
  - the given Column, or the first Column by `order_index` when there is none
  - the bottom Position
  - `created_at` = `modified_at` = now
  - a 201 status
- **The fake's request-body rules are now a table** (`checkBody` with `FieldRule`s: type, required, nullable, min and max length in code points, extra fields forbidden). It covers `ColumnRename` and `TaskCreate`. Add `TaskEdit`, `TaskMove` and `SettingsUpdate` there in later tickets.
- `test/fake-kanbi.test.ts` covers the create rules: the given Column, the first Column, and 422s for each bad field.
- `test/task-create.test.ts` has `fieldError(column, label)`. It finds a field's error the way a screen reader does: `aria-invalid` plus `aria-errormessage`, which Quasar sets.
- `clickButton` now works on any wrapper, not just the app root.

**Tests:** `test/task-create.test.ts` (15 tests) covers:

- creating, with what the server holds checked
- the form starting empty next time, and focus returning to the button
- Cancel
- the Task showing before the server answers
- the server's Task swapped in
- client checks: no title, spaces only, over 200, a description over 10,000; 200 emoji allowed
- a 500 rollback with a toast
- a 422 with errors beside their fields and the text kept
- a 422 that names no field, shown in the form
- a 404 rollback with a toast
- a late 422 keeping the new draft

60 tests pass, plus `typecheck`, `lint` and `prettier --check`. Each slice was red before green this time, including the fake's create rules, which were driven by their contract tests first.

**Review** (standards and spec, in parallel):

- **Fixed:** a 404 dropped silently (now `reportFailure`, shared with the rename); a late 422 overwriting a new draft; `replaceTask(…, null)` meaning remove (now split); `characterCount` exported for no reason; inconsistent error codes in the fake's null check; a redundant seed in a test.
- **Kept:**
  - the form's separate `title`/`description` refs and errors object (small, and in one component)
  - the shared `checkBody` refactor (it replaces ticket 03's one-off check without changing behaviour)
  - Cancel and focus handling (US 65/66, and the precedent from ticket 03)
