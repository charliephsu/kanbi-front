# 02: Startup failure states

**What to build:** When the app can't load my Board, it tells me exactly why and lets me retry. There are three cases: the API key in `.env` was rejected, the server can't be reached, or the server has no Board yet.

**Blocked by:** 01 (Walking skeleton: read-only Board)

**Status:** finished

- [x] Any 401 from any request switches the app to a full-page screen that says "The API key in `.env` was rejected", with a Retry button.
- [x] A network failure (no response) shows a full-page "Can't reach the server" screen with a Retry button.
- [x] A 404 from loading the Board shows an empty state that says "This server has no Board yet", with a Retry button.
- [x] Retry clears the failure state and loads the Board again. A Retry that succeeds shows the Board.
- [x] Other server errors show a toast with the server's `detail`.
- [x] Vitest page tests cover each state, using the fake's on-demand failures, and Retry recovering once the fake is healthy again.

## Comments

### 2026-11-29: implemented (agent)

**What landed**

- `onApiError(listener)` in `src/api/client.ts`. Every `ApiError` that `unwrap()` throws is passed to the listeners before the caller sees it, which is how "any 401 from any request" is caught without each caller doing it.
- `App.vue` is the one place that maps an error kind to app-wide handling:
  - `unauthorized` → the session store's `key-rejected`
  - `network` → `server-unreachable`
  - `server` → a negative Notify toast with `detail`
  - `not-found` and `validation` are left to the page that made the request (the Board page for the 404; ticket 05 for field errors).
- `src/stores/session-store.ts` holds `failure` (`key-rejected` | `server-unreachable` | null), with `fail()` and `clear()`. A rejected key outranks an unreachable server.
- `SessionFailureScreen.vue` replaces the whole layout (no navigation) with the title, a hint and Retry.
- `BoardPage`:
  - a 404 shows "This server has no Board yet" with Retry
  - any other load error shows "The Board couldn't be loaded" with Retry, next to the toast. This replaces ticket 01's banner.
- Quasar's `Notify` plugin is on, in `quasar.config.ts` and in the test harness.

**Decisions**

- **Retry remounts rather than refetching by hand.** `clear()` only resets the state. `<router-view>` then remounts the current page, which loads its own data. On `/` that reloads the Board, as the ticket asks. On a later page it reloads whatever that page needs, which is what the spec's "Retry clears the state and refetches" means.
- **Server errors toast globally.** Every `server`-kind failure toasts once, from App.vue. **Later tickets must not toast `server` errors themselves**, or the user sees two toasts. They should only roll back and rethrow, and toast or show 422s and 404s themselves.
- **A refetch that answers 404 clears the Board**, so a stale Board is never shown after the server says it has none (tested).
- **The fallback panel for other load errors** isn't in the ticket. It's there so the page is never blank after the toast fades.
- **Not done (cosmetic):** after a 401 on a refetch, Retry briefly shows the old Board before the key screen comes back.

**Test tooling**

- Fake: `failUntilHealed(failure, match)` keeps failing until `heal()`. `removeBoard()` empties the server, so `GET /board` gives a real 404. `reset()` heals.
- Harness:
  - `clickButton(wrapper, label)`.
  - `toastsOnScreen()` returns the text of every `[role="alert"]`. Toasts are a global Quasar child app and outlast a test, so give each test's `detail` its own wording.
  - A `q-btn` with an `icon` has the icon's ligature name in its text (such as "refreshRetry"). Keep that in mind when matching buttons.

**Tests:**

- `test/app-shell.test.ts`: the key screen; Retry recovering; Retry rejected again; a 401 on a later request (the refetch); the unreachable screen; Retry recovering once healed.
- `test/board-page.test.ts`: the no-Board empty state; Retry recovering; the Board disappearing on refetch; a server-error toast with Retry; the Board staying on screen when a refetch fails.
- 19 tests pass, plus `typecheck`, `lint` and `prettier --check`.
- TDD note: two tests went green straight away. The network handling was written in the first slice, and the later-request 401 needed nothing new because the mechanism is global. I checked both paths by sabotaging the code and watching the tests fail.

**Review** (standards and spec, in parallel):

- **Fixed:** the kind-handling was split between App.vue and the store, so it's now one switch; renamed `retry()` → `clear()`, `MESSAGES` → `SCREENS`, `lasting` → `untilHealed`; the unreachable title reuses `NETWORK_ERROR_DETAIL`; the toast query uses `role="alert"`, not a private Quasar class.
- **Kept:**
  - the plugin list is written twice: `quasar.config.ts` takes names, the harness takes objects, and each has a comment.
  - the two Board error panels stay separate.
  - "session" is the spec's own word for this state, so it isn't added to GLOSSARY.md.
  - the no-Board tests use `removeBoard()` (a real 404 from the fake) rather than `failNext`.
