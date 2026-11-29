/**
 * Reads the Kanbi settings from the environment (`.env` or the shell) for
 * quasar.config.ts.
 */
export const DEFAULT_API_BASE_URL = 'http://localhost:8000'

export interface KanbiEnv {
  apiBaseUrl: string
  /** Empty when API_KEY isn't set; `requireApiKey()` turns that into a hard stop. */
  apiKey: string
}

export const MISSING_API_KEY_MESSAGE =
  'API_KEY is not set. Copy .env.example to .env and set API_KEY to your Kanbi API key.'

export function readKanbiEnv(env: Record<string, unknown>): KanbiEnv {
  const apiKey = typeof env.API_KEY === 'string' ? env.API_KEY.trim() : ''
  const rawBaseUrl = typeof env.API_BASE_URL === 'string' ? env.API_BASE_URL.trim() : ''
  const apiBaseUrl = (rawBaseUrl === '' ? DEFAULT_API_BASE_URL : rawBaseUrl).replace(/\/+$/, '')
  return { apiBaseUrl, apiKey }
}

/**
 * A Vite plugin that stops the dev server and the build straight away when the
 * API key is missing. It lives in Vite rather than at the top of
 * quasar.config.ts so that `quasar prepare` (run on postinstall to generate
 * types) still works on a fresh clone without a `.env`.
 */
// Typed by shape rather than as Vite's `Plugin`, so it fits whichever copy of
// Vite the Quasar CLI uses.
export function requireApiKey(env: KanbiEnv): { name: string; config: () => void } {
  return {
    name: 'kanbi:require-api-key',
    config() {
      if (env.apiKey === '') {
        throw new Error(MISSING_API_KEY_MESSAGE)
      }
    },
  }
}
