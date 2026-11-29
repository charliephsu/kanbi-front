# 01: Walking skeleton: read-only Board

**What to build:** Opening the app shows my Board: its name, every Column in server order, and each Column's Tasks in Position order, with each Task's title and a faded two-line preview of its plain-text description. The app reads the API base URL and API key from `.env` and fails fast without a key. This ticket also sets up the tooling every later ticket builds on: the generated API types, the typed client, the MSW fake Kanbi backend and the page-mounting test harness. See the spec at `.scratch/kanbi-front-v1/spec.md` and ADR-0001.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The Quasar app is scaffolded as a single-page app on Vite, with Vue 3 `<script setup>`, TypeScript in strict mode, Pinia, npm, ESLint and Prettier (Quasar defaults), and `vue-tsc` type-checking in the build. Quasar's dark mode is set to `auto`.
- [ ] `API_BASE_URL` (default `http://localhost:8000`) and `API_KEY` are read from `.env`. A missing `API_KEY` stops the dev server and the build with a clear message.
- [ ] `.env.example` is committed with placeholder values. `.gitignore` excludes `.env`, `node_modules/`, build output and test artefacts.
- [ ] In development, the dev server proxies `/api` to `API_BASE_URL`.
- [ ] An npm script generates TypeScript types from `openapi.json`, and the generated types are used by the client.
- [ ] A single typed client (`openapi-fetch`) sends `X-API-Key` on every request. It turns every failure into one app error shape: kind (`unauthorized`, `not-found`, `validation`, `network`, `server`), `detail` and field errors. It handles both the `ErrorResponse` and `HTTPValidationError` shapes for 422.
- [ ] An in-memory MSW fake of the Kanbi API is typed from the generated types. It holds one Board of Columns and Tasks, returns 401 for a missing or wrong key, and can be seeded and made to fail on demand. It is ready for later tickets to add endpoint rules to.
- [ ] A test harness mounts a real page with the real router, Pinia and client against the fake.
- [ ] The Board page at `/` shows the Board name, its Columns in `order_index` order, and their Tasks in Position order, each with its title and a two-line, faded, truncated description preview that keeps line breaks.
- [ ] A loading indicator shows while the Board is fetched.
- [ ] The Board refetches when the browser tab becomes visible again.
- [ ] The app shell has navigation to Board, Task List and Settings. The last two can be placeholders here.
- [ ] Vitest page tests cover rendering Columns and Tasks in order, the description preview, and the refetch when the tab becomes visible.
- [ ] Words follow `GLOSSARY.md` (Board, Column, Task) in UI copy and code names.
