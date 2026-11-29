# 03: Rename a Column inline

**What to build:** I can rename any Column by clicking its header and typing. The new name shows straight away and is saved. If the server rejects it, the old name comes back and I'm told why.

**Blocked by:** 01 (Walking skeleton: read-only Board)

**Status:** ready-for-agent

- [ ] Clicking a Column header (or pressing Enter when it has keyboard focus) turns it into a labelled text field holding the current name.
- [ ] Enter or clicking away saves, and Escape cancels and puts the old name back.
- [ ] An empty name, or one over 50 characters, is blocked before sending, with the reason shown next to the field.
- [ ] The rename shows on the Board immediately, and the server's response is taken as the final name.
- [ ] A failed rename puts the old name back and shows the error: a field error for a 422, a toast with `detail` otherwise.
- [ ] The fake backend supports renaming a Column and rejects any field other than `name`.
- [ ] Vitest page tests cover a successful rename, cancelling, client-side validation and rollback on a server failure.
