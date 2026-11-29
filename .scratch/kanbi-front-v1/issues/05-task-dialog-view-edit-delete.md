# 05: Task dialog: view, edit, delete

**What to build:** Clicking a Task opens a dialog showing its title, description, Column, and created and modified times. There I can edit the title and description, or delete the Task after confirming. The open Task is in the URL, so a refresh or a shared link reopens it.

**Blocked by:** 01 (Walking skeleton: read-only Board)

**Status:** ready-for-agent

- [ ] Clicking a Task on the Board (or pressing Enter when it has focus) opens the Task dialog and adds `?task=<id>` to the URL. Closing the dialog removes it.
- [ ] Loading `/?task=<id>` directly opens the dialog for that Task.
- [ ] A `?task=` id that doesn't exist shows a "Task not found" toast and removes the parameter.
- [ ] The dialog shows the title, description, Column name, and the created and modified timestamps. Timestamps show in UTC for now; ticket 07 switches them to the Timezone.
- [ ] Saving sends only the fields that changed. Clearing the description sends `null`, and an empty title is blocked before sending.
- [ ] Edits show on the Board immediately and roll back on failure, with field errors for a 422 and a toast otherwise.
- [ ] Delete asks for confirmation. The Task then vanishes immediately and comes back with an error if the delete fails.
- [ ] The dialog is a single component that ticket 08 can also open from the Task List.
- [ ] The fake backend supports getting, editing (only the fields sent change, `null` clears the description, at least one field is required) and deleting a Task, re-numbering the Positions left behind.
- [ ] Vitest page tests cover opening by click and by deep link, a missing Task, editing, clearing the description, deleting with confirmation and rollback for both edit and delete.
