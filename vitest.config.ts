import { defineConfig, mergeConfig } from 'vitest/config'
import { FAKE_API_BASE_URL, FAKE_API_KEY } from './test/fake-kanbi/constants'

export default defineConfig(async () => {
  // The Quasar config refuses to load without an API key. Tests never use a
  // real one, so hand it the fake's key. Quasar copies process.env when its
  // modules load, hence the dynamic import after this line.
  process.env.API_KEY ??= FAKE_API_KEY
  const { getTestingConfig } = await import('@quasar/app-vite/testing')

  const quasarConfig = await getTestingConfig()
  // Quasar warms up its dev-server entry, which tests never load (they mount
  // the app themselves) and which only exists after `quasar dev`.
  delete quasarConfig.server?.warmup

  return mergeConfig(quasarConfig, {
    define: {
      // Every test talks to the in-memory fake, whatever is in `.env`.
      'import.meta.env.API_BASE_URL': JSON.stringify(FAKE_API_BASE_URL),
      'import.meta.env.API_KEY': JSON.stringify(FAKE_API_KEY),
    },
    test: {
      environment: 'jsdom',
      include: ['test/**/*.test.ts'],
      setupFiles: ['test/browser-gaps.ts', 'test/setup.ts'],
      restoreMocks: true,
    },
  })
})
