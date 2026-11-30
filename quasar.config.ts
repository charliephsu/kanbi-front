// Configuration for your app
// https://quasar.dev/quasar-cli-vite/quasar-config-file

import { defineConfig } from '#q-app'
import { readKanbiEnv, requireApiKey } from './kanbi-env'
import { quasarFrameworkConfig } from './src/quasar-options'

export default defineConfig((ctx) => {
  // Quasar replaces each `import.meta.env.X` here with its value from `.env`
  // or the shell; a bare `import.meta.env` would be an empty object.
  const kanbiEnv = readKanbiEnv({
    API_BASE_URL: import.meta.env.API_BASE_URL,
    API_KEY: import.meta.env.API_KEY,
  })

  return {
    boot: [],

    css: ['app.scss'],

    extras: ['roboto-font', 'material-icons'],

    build: {
      target: {
        browser: ['es2022', 'firefox115', 'chrome115', 'safari14'],
      },

      typescript: {
        strict: true,
        vueShim: true,
      },

      vueRouterMode: 'history',

      defineEnv: {
        // In dev the browser calls the dev server, which proxies /api to
        // API_BASE_URL. A build calls the API directly.
        API_BASE_URL: ctx.dev ? '' : kanbiEnv.apiBaseUrl,
        // Embedded in the bundle on purpose: see docs/adr/0001-api-key-from-env.md
        API_KEY: kanbiEnv.apiKey,
      },

      vitePlugins: [
        // Stops `quasar dev` and `quasar build` when API_KEY is missing.
        requireApiKey(kanbiEnv),
        [
          'vite-plugin-checker',
          {
            vueTsc: true,
            eslint: {
              lintCommand: 'eslint -c ./eslint.config.js "./src*/**/*.{ts,js,mjs,cjs,vue}"',
              useFlatConfig: true,
            },
          },
          { server: false },
        ],
      ],
    },

    devServer: {
      open: false,
      proxy: {
        '/api': {
          target: kanbiEnv.apiBaseUrl,
          changeOrigin: true,
        },
      },
    },

    framework: {
      config: quasarFrameworkConfig,
      // Keep in step with the plugins test/harness.ts installs.
      plugins: ['Notify'],
    },

    animations: [],
  }
})
