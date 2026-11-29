# 01: Walking skeleton: read-only Board

**What to build:** Opening the app shows my Board: its name, every Column in server order, and each Column's Tasks in Position order, with each Task's title and a faded two-line preview of its plain-text description. The app reads the API base URL and API key from `.env` and fails fast without a key. This ticket also sets up the tooling every later ticket builds on: the generated API types, the typed client, the MSW fake Kanbi backend and the page-mounting test harness. See the spec at `.scratch/kanbi-front-v1/spec.md` and ADR-0001.

**Blocked by:** None (can start immediately)

**Status:** finished

- [x] The Quasar app is scaffolded as a single-page app on Vite, with Vue 3 `<script setup>`, TypeScript in strict mode, Pinia, npm, ESLint and Prettier (Quasar defaults), and `vue-tsc` type-checking in the build. Quasar's dark mode is set to `auto`.
- [x] `API_BASE_URL` (default `http://localhost:8000`) and `API_KEY` are read from `.env`. A missing `API_KEY` stops the dev server and the build with a clear message.
- [x] `.env.example` is committed with placeholder values. `.gitignore` excludes `.env`, `node_modules/`, build output and test artefacts.
- [x] In development, the dev server proxies `/api` to `API_BASE_URL`.
- [x] An npm script generates TypeScript types from `openapi.json`, and the generated types are used by the client.
- [x] A single typed client (`openapi-fetch`) sends `X-API-Key` on every request. It turns every failure into one app error shape: kind (`unauthorized`, `not-found`, `validation`, `network`, `server`), `detail` and field errors. It handles both the `ErrorResponse` and `HTTPValidationError` shapes for 422.
- [x] An in-memory MSW fake of the Kanbi API is typed from the generated types. It holds one Board of Columns and Tasks, returns 401 for a missing or wrong key, and can be seeded and made to fail on demand. It is ready for later tickets to add endpoint rules to.
- [x] A test harness mounts a real page with the real router, Pinia and client against the fake.
- [x] The Board page at `/` shows the Board name, its Columns in `order_index` order, and their Tasks in Position order, each with its title and a two-line, faded, truncated description preview that keeps line breaks.
- [x] A loading indicator shows while the Board is fetched.
- [x] The Board refetches when the browser tab becomes visible again.
- [x] The app shell has navigation to Board, Task List and Settings. The last two can be placeholders here.
- [x] Vitest page tests cover rendering Columns and Tasks in order, the description preview, and the refetch when the tab becomes visible.
- [x] Words follow `GLOSSARY.md` (Board, Column, Task) in UI copy and code names.

## Comments

### 2026-11-29: implemented (agent)

**What landed**

- Quasar SPA on `@quasar/app-vite` v3 (Vite 8), Vue 3 `<script setup>`, strict TypeScript, Pinia, ESLint + Prettier with Quasar's TS defaults. `vite-plugin-checker` runs `vue-tsc` and ESLint during `quasar build` (I checked that a planted type error fails the build with exit code 2).
- TypeScript is pinned to `~5.9`. `openapi-typescript` 7 needs TS 5, and TS 7 breaks other peers.
- Scripts: `dev`, `build`, `typecheck`, `lint`, `format`, `test`, `test:watch`, `api:types`, which regenerates `src/api/schema.d.ts` from `openapi.json`.

**Decisions**

- **Env and fail-fast.** Quasar v3 loads `.env` and passes the values into `quasar.config.ts` as `import.meta.env.X`. Each value must be read on its own line, because a bare `import.meta.env` there is `{}`.
  - The missing-key check lives in a tiny Vite plugin (`requireApiKey` in `kanbi-env.ts`), not at the top of the config. That way `quasar dev` and `quasar build` stop with a clear message, while `quasar prepare` (postinstall) still works on a fresh clone without `.env`.
  - All three were checked by hand.
- **Base URL.** In dev the app's `API_BASE_URL` is empty and calls go to `/api` through the dev proxy (checked against a stand-in backend: the path and `X-API-Key` both arrive). A build embeds `API_BASE_URL` and calls it directly, so the backend must allow CORS from wherever the build is served.
- **Client.** `src/api/client.ts` exports `kanbiClient` (openapi-fetch) and `unwrap()`, which returns the data or throws an `ApiError` (`src/api/errors.ts`).
  - Only a fetch `TypeError` counts as `network`. Any other rejection counts as `server`.
  - Both 422 shapes are read: `ErrorResponse` and `HTTPValidationError`.
  - The client looks up `fetch` lazily on each request, so MSW (installed after import) intercepts it.
- **Ordering.** The store sorts Columns by `order_index` and Tasks by `position`, in case the server doesn't. The fake already returns them sorted (as the real API does), so the tests show the order on screen rather than the client-side sort itself.
- **Refetch on visible** is wired in `BoardPage` through `useRefetchOnVisible`, not inside the store. The spec says "the store refetches". It's done this way so the listener lives and dies with the Board page and the store stays free of DOM side effects. The store's `fetchBoard()` ignores stale responses.
- **Loading indicator** shows only on the first load. Refetches keep the current Board on screen rather than flashing a spinner.
- **Load error.** A plain banner with the server's `detail` shows when the first load fails, so the page is never blank. Ticket 02 should replace it with the full-page 401, unreachable and no-Board states, and update the test "shows the server's reason when the Board can't be loaded".

**Test tooling (for later tickets)**

- `vitest.config.ts` builds on Quasar's `getTestingConfig()`, so tests get the app's real aliases, Quasar plugin and defines. It points `API_BASE_URL` and `API_KEY` at the fake whatever is in `.env`.
- `test/fake-kanbi/` is the MSW fake.
  - `fakeKanbi.seed({...})` sets its state. `fakeKanbi.failNext(failure, { method, path })` makes it fail once (`unauthorized`, `not-found`, `validation`, `server`, `network`). Setting `fakeKanbi.acceptedApiKey` to something else makes every request a 401.
  - `fakeKanbi.state` holds what the server holds, for assertions.
  - Add endpoints as `this.route(...)` entries in `handlers`. Each route checks the key and any armed failure first.
  - Not yet built: emitting `HTTPValidationError` bodies (ticket 05), a persistent failure, and "no Board" (ticket 02).
- `test/harness.ts`: `mountApp(path)` mounts the real App, router, Pinia and Quasar. Also `eventually()`, `leaveTab()` and `returnToTab()`.
- `test/browser-gaps.ts` stands in for browser features jsdom lacks: `matchMedia`, `ResizeObserver` and `scrollTo`.

**Tests:** `test/board-page.test.ts` covers Columns in order, Tasks in Position order, the preview (plain text, line breaks kept, absent when there's no description), loading, refetch on visible, no refetch while hidden, and the load-error detail. `test/app-shell.test.ts` covers navigation. 9 tests pass, plus `typecheck`, `lint` and `prettier --check`.

- TDD note: several slices went green straight away because the page was written slightly ahead of its tests. I checked the visibility tests by sabotaging the code and watching them fail.

**Review** (standards and spec, two parallel reviewers): fixed the hidden-tab test (it asserted on the fake's request log, not the screen), the `network` mislabelling, the duplicated status switches, unused fake helpers and duplicated strings, and renamed `request()` to `unwrap()`. Kept as decisions: the refetch living in the page, the banner, the defensive sort, and a separate failure-kind union in the fake (kept independent of app code on purpose).
