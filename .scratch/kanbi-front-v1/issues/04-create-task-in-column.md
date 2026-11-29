# 04: Create a Task in a Column

**What to build:** At the bottom of each Column I can add a Task with a title and an optional description. It appears straight away at the bottom of that Column. If the server rejects it, it disappears again and I'm told why.

**Blocked by:** 01 (Walking skeleton: read-only Board)

**Status:** ready-for-agent

- [ ] Each Column has an "add" button at the bottom that opens a small form with labelled fields: title (required, 1–200 characters) and description (optional, up to 10,000 characters, plain text).
- [ ] Length limits and a missing title are caught before sending.
- [ ] Submitting adds the Task at the bottom of that Column immediately, then swaps in the server's Task.
- [ ] A failed create removes the placeholder Task and shows the error: field errors next to their fields for a 422, a toast with `detail` otherwise.
- [ ] The fake backend creates Tasks with the API's rules: the Task goes into the given Column, or the first Column when none is given, at the bottom Position, with created and modified timestamps.
- [ ] Vitest page tests cover a successful create, validation, rollback on failure and field errors.
