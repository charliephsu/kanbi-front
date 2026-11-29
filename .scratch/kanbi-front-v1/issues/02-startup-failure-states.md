# 02: Startup failure states

**What to build:** When the app can't load my Board, it tells me exactly why and lets me retry. There are three cases: the API key in `.env` was rejected, the server can't be reached, or the server has no Board yet.

**Blocked by:** 01 (Walking skeleton: read-only Board)

**Status:** ready-for-agent

- [ ] Any 401 from any request switches the app to a full-page screen that says "The API key in `.env` was rejected", with a Retry button.
- [ ] A network failure (no response) shows a full-page "Can't reach the server" screen with a Retry button.
- [ ] A 404 from loading the Board shows an empty state that says "This server has no Board yet", with a Retry button.
- [ ] Retry clears the failure state and loads the Board again. A Retry that succeeds shows the Board.
- [ ] Other server errors show a toast with the server's `detail`.
- [ ] Vitest page tests cover each state, using the fake's on-demand failures, and Retry recovering once the fake is healthy again.
