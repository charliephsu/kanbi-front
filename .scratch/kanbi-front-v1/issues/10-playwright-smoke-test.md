# 10: Playwright smoke test

**What to build:** One browser test proves the main flow works end to end in a real browser: load the Board, create a Task, and Move it to another Column.

**Blocked by:** 04 (Create a Task in a Column), 06 (Move Tasks: drag-and-drop and "Move to…")

**Status:** done

- [x] Playwright is set up with an npm script and runs the app against the MSW fake in the browser. No real backend is needed.
- [x] The test loads the Board and sees the seeded Columns and Tasks.
- [x] It creates a Task in the first Column and sees it at the bottom.
- [x] It Moves that Task to another Column, using the "Move to…" menu or a drag, and sees it there.
- [x] It passes from a clean checkout after `npm install`.

## Comments

**2026-11-30, implementation notes (agent)**

- **Decision: how the browser reaches the fake.** The user chose Playwright routing over an MSW service worker. `e2e/fixtures.ts` gives each test its own `FakeKanbi` (automatic fixture). It answers every `/api/...` request from the page with `page.route`, which hands the request to msw's `getResponse(fakeKanbi.handlers, …)`, re-addressed to `FAKE_API_BASE_URL`. So the fake's handlers run in the Playwright (Node) process, not in the page. That needs no app code, no `mockServiceWorker.js`, and the test can seed the fake directly. spec.md's wording was updated to match. Any request the fake can't answer gets a 501 and fails the test at teardown, as `onUnhandledFrame: 'error'` does in Vitest.
- **The server.** `playwright.config.ts` starts `quasar dev --port 9321` with `API_KEY` set to the fake's key. Quasar's env loader (`@quasar/app-vite/lib/utils/env.js`) lets the shell win over `.env`, so a developer's real key in `.env` is never sent. Without `.env` (a clean checkout) the key check passes too. Port 9321 and `reuseExistingServer: false` mean a dev server you already have running is never reused.
- **Clean checkout.** `npm run test:e2e` runs `playwright install chromium` first, through the `pretest:e2e` script. It downloads Chromium the first time and does nothing after that.
- **The test** (`e2e/board.smoke.spec.ts`) seeds three Columns with Tasks, checks them, adds "Water the plants" to the first Column and sees it at the bottom. It waits for the placeholder to clear, Moves the Task to "Done" with the "Move to…" menu, and checks the Board again after a reload so the Move is known to be saved.
- **Checked that it can fail.** With the menu temporarily wired to the wrong Column, the test failed at the "Done" assertion.
- **Code review:** both reviews came back with no hard findings. Applied: a `Locator` type and helpers, one way to find a Column, comments on the deep import and the unhandled-request rule. Left as is: forwarding the browser's headers unchanged to the fake (no handler checks Host or Origin), and the `/api/` route prefix (all API calls use it).
