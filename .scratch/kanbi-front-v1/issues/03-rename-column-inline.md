# 03: Rename a Column inline

**What to build:** I can rename any Column by clicking its header and typing. The new name shows straight away and is saved. If the server rejects it, the old name comes back and I'm told why.

**Blocked by:** 01 (Walking skeleton: read-only Board)

**Status:** finished

- [x] Clicking a Column header (or pressing Enter when it has keyboard focus) turns it into a labelled text field holding the current name.
- [x] Enter or clicking away saves, and Escape cancels and puts the old name back.
- [x] An empty name, or one over 50 characters, is blocked before sending, with the reason shown next to the field.
- [x] The rename shows on the Board immediately, and the server's response is taken as the final name.
- [x] A failed rename puts the old name back and shows the error: a field error for a 422, a toast with `detail` otherwise.
- [x] The fake backend supports renaming a Column and rejects any field other than `name`.
- [x] Vitest page tests cover a successful rename, cancelling, client-side validation and rollback on a server failure.

## Comments

### 2026-11-29: implemented (agent)

**What landed**

- **The header.** In `BoardColumn.vue` the Column name is a native `<button>` inside the `<h2>`, so a click or Enter on it opens a `q-input` labelled "Column name" with the current name. The field takes focus.
  - Enter or clicking away saves, and Escape cancels.
  - After Enter or Escape, focus goes back to the header button (US 65). After a click elsewhere it stays where the user clicked.
- **Client checks** before sending:
  - an empty or spaces-only name: "Enter a name for the Column"
  - over 50 characters: "Use 50 characters or fewer (this is N)"
  
  Characters are counted in code points, as Pydantic does, so an emoji counts as one. The field stays open with the reason shown under it.
- **The store.** `boardStore.renameColumn(columnId, name)` is optimistic. It sets the name, sends `PATCH /columns/{column_id}`, and takes the server's `name` as final. On failure it puts the old name back and rethrows. It looks the Column up by id again before writing, in case a refetch replaced the Board meanwhile.
- **Failures:**
  - a 422 reopens the field holding the rejected text, with the server's message for `name` (or `detail`) under it
  - a 404 shows a toast with `detail`, from the Column itself
  - a `server` error is toasted app-wide by App.vue (ticket 02's rule)
  - a 401 or network failure goes to the session screens
- **Helpers:**
  - `fieldErrorMessage(error, field)` in `src/api/errors.ts` finds the server's message for one body field. It's ready for ticket 04's and ticket 05's forms.
  - `showErrorToast()` in `src/notify.ts` is now the one way to toast. App.vue uses it too.
- **An unchanged name** closes the field without sending anything.

**Decisions**

- **On a 422 the field reopens with what the user typed**, rather than just snapping back. The Board underneath has the old name back, which Escape reveals, so the user can fix the name instead of retyping it. The ticket's "puts the old name back" holds for the Board, and the field is an editor on top of it.
- **Spaces-only names are blocked**, even though `minLength: 1` would accept them, because a blank-looking Column name is useless. Names are otherwise sent exactly as typed, not trimmed.
- **A known gap, not handled:** a refetch that started before a rename and lands after it would show the old name until the next refetch.

**Test tooling**

- The fake now has `PATCH /columns/{column_id}` with the API's rules: only `name`; 1–50 code points; `extra_forbidden` for any other field; a 404 for an unknown Column.
- `route()` now takes openapi.json-style paths (`/columns/{column_id}`) and turns them into MSW's `:column_id`. Use the openapi form in `failNext({ path })` too.
- `test/board-screen.ts` holds `boardOnScreen`, `columnNamesOnScreen` and `columnAt`, shared by the Board page tests.
- `test/fake-kanbi.test.ts` checks API rules the app never exercises: it rejects extra fields and answers 404 for an unknown Column.
- Gotchas:
  - Quasar's `q-input` emits `blur` only when focus has really left. Use `field.element.blur()` in tests, not `trigger('blur')`.
  - jsdom doesn't turn Enter on a focused button into a click, so the keyboard test checks there is a real `<button>` and that the field takes focus.

**Tests:** `test/column-rename.test.ts` (16 tests) covers:

- saving with Enter and on blur
- opening from the keyboard
- Escape (nothing saved)
- focus returning to the header after Enter and Escape
- blocking empty, spaces-only and 51-character names; accepting 50 characters and 50 emoji
- a 422 rollback with the field error and the text kept; a 500 rollback with a toast; a 404 rollback with a toast
- the server's answer taken as final (a one-off MSW handler that tidies the name)
- the new name showing before the response arrives

37 tests pass, plus `typecheck`, `lint` and `prettier --check`. Several slices went green on first run because the component was written slightly ahead of its tests. I checked each path by breaking it on purpose (no rollback, no client check, no 404 toast, server name ignored, draft lost on a 422), and each was caught, after adding the two tests that were missing.

**Review** (standards and spec, in parallel):

- **Fixed:**
  - focus is lost after Enter or Escape
  - the length is counted in UTF-16 units rather than code points (in the app and the fake)
  - duplicated lookup-and-assign in the store (`setColumnName`)
  - names: `columnNameProblem` → `columnNameError`, `showRenameFailure` → `handleRenameFailure`
  - import order
- **Kept:**
  - the raw MSW handler in the "server's answer" test. It's still at the HTTP seam, and adding a "tidy names" switch to the fake would be speculative.
  - the markup check in the keyboard test (jsdom limit, as above).
  - `fieldErrorMessage` stays a free function next to the error-body readers.
  - edit state lives in `BoardColumn`. Pull it into a `ColumnName` component if ticket 04's add form makes the Column crowded.
