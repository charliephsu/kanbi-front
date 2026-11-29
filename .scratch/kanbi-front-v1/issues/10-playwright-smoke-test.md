# 10: Playwright smoke test

**What to build:** One browser test proves the main flow works end to end in a real browser: load the Board, create a Task, and Move it to another Column.

**Blocked by:** 04 (Create a Task in a Column), 06 (Move Tasks: drag-and-drop and "Move to…")

**Status:** ready-for-agent

- [ ] Playwright is set up with an npm script and runs the app against the MSW fake in the browser. No real backend is needed.
- [ ] The test loads the Board and sees the seeded Columns and Tasks.
- [ ] It creates a Task in the first Column and sees it at the bottom.
- [ ] It Moves that Task to another Column, using the "Move to…" menu or a drag, and sees it there.
- [ ] It passes from a clean checkout after `npm install`.
