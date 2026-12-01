# Kanbi front

A web app for the Kanbi kanban API. You see your Board, add and edit Tasks, Move them between Columns, search every Task in the Task List, and see times in your own Timezone. Built with Quasar (Vue 3, TypeScript, Vite).

## What you need

- **Node.js 20 or newer**, with npm.
- **A running Kanbi API server.** This repo is the frontend only. By default it expects the API at `http://localhost:8000`.
- **A Kanbi API key** for that server.

## Set up

1. Install the dependencies:

   ```sh
   npm install
   ```

2. Create your `.env` from the example and fill it in:

   ```sh
   cp .env.example .env
   ```

   | Setting        | What it is                                                | Default                 |
   | -------------- | --------------------------------------------------------- | ----------------------- |
   | `API_BASE_URL` | Where the Kanbi API runs.                                 | `http://localhost:8000` |
   | `API_KEY`      | Your Kanbi API key, sent as `X-API-Key` on every request. | none: required          |

   `.env` is git-ignored, so your key is never committed. Without `API_KEY`, the dev server and the build stop straight away with a message saying what to do.

## Start the app

```sh
npm run dev
```

Open `http://localhost:9100`. The port is set in `quasar.config.ts` (`devServer.port`), away from Quasar's default 9000, which other local apps often use. If 9100 is busy too, run `npx quasar dev --port <another-port>`.

In development, the dev server proxies `/api` to `API_BASE_URL`, so there are no CORS problems. Start your Kanbi API server first. If the app can't reach it, it shows "Can't reach the server" with a Retry button. If the key is wrong, it shows "The API key in .env was rejected".

## Build for production

```sh
npm run build
```

This type-checks and lints the code, then writes the app to `dist/spa`. Serve that folder with any static web server.

A built app calls `API_BASE_URL` directly (there is no proxy), so the Kanbi API must allow CORS from wherever you serve it.

> **The API key is embedded in the built app**, readable by anyone who can load it. That's fine for a personal or trusted-network tool, but don't deploy the build publicly as it is. See [ADR 0001](docs/adr/0001-api-key-from-env.md).

## Other commands

| Command              | What it does                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`           | Runs the test suite once (Vitest, against an in-memory fake Kanbi API; no server or key needed).                                                              |
| `npm run test:watch` | Runs the tests in watch mode.                                                                                                                                 |
| `npm run test:e2e`   | Runs the browser smoke test (Playwright, against `quasar dev` on port 9321 and the same fake API; no server or key needed). Installs Chromium the first time. |
| `npm run typecheck`  | Type-checks the code with `vue-tsc`.                                                                                                                          |
| `npm run lint`       | Lints the code with ESLint.                                                                                                                                   |
| `npm run format`     | Formats the code with Prettier.                                                                                                                               |
| `npm run api:types`  | Regenerates `src/api/schema.d.ts` from `openapi.json`. Run it after updating `openapi.json` to match a changed API.                                           |

## More

- `GLOSSARY.md`: the words the app uses (Board, Column, Task, Position, Move, Task List, Timezone).
- `docs/adr/`: decisions and their reasons.
- `.scratch/kanbi-front-v1/`: the spec and the tickets it was built from.
