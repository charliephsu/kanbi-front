# API key comes from `.env` and ships in the bundle

The Kanbi API requires an `X-API-Key` header on every call, and this frontend calls it straight from the browser. We read the key from `.env` (`API_KEY`) at build time. That means it is embedded in the built JavaScript and readable by anyone who can load the app. We accept this because Kanbi front is a personal or trusted-network tool that is never deployed publicly. `.env` stays out of git, and only `.env.example` is committed.

## Considered Options

- **Connect screen, with the key stored in `localStorage`**: the user pastes the key at runtime. Rejected as unnecessary friction for a single trusted user.
- **SSR or a proxy that keeps the key server-side**: the only option that actually keeps the key secret. Rejected because this repo is frontend only, with no server of its own.

## Consequences

Before any public deployment, revisit this decision: move to the proxy option, or have the backend issue per-user credentials.
