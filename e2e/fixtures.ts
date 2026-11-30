/**
 * Playwright fixtures for the browser tests. Every test gets its own fake
 * Kanbi API (the same MSW handlers the Vitest suite uses), and every API
 * request the page makes is answered by it. No real backend is involved.
 */
import { test as base, type Route } from '@playwright/test'
import { getResponse } from 'msw'
// Not the `test/fake-kanbi` barrel: importing it creates Vitest's shared
// fake and its Node MSW server, which this runner doesn't want.
import { FAKE_API_BASE_URL } from '../test/fake-kanbi/constants'
import { FakeKanbi } from '../test/fake-kanbi/fake-kanbi'

export { expect } from '@playwright/test'

export const test = base.extend<{ fakeKanbi: FakeKanbi }>({
  // Automatic, so even a test that never mentions the fake talks to it.
  fakeKanbi: [
    async ({ page }, use) => {
      const fakeKanbi = new FakeKanbi()
      const unhandled: string[] = []

      await page.route(
        (url) => url.pathname.startsWith('/api/'),
        async (route) => {
          const response = await answerFromFake(fakeKanbi, route)
          if (response === undefined) {
            unhandled.push(`${route.request().method()} ${route.request().url()}`)
            await route.fulfill({ status: 501, body: 'Not implemented by the fake Kanbi API' })
            return
          }
          await route.fulfill({
            status: response.status,
            headers: Object.fromEntries(response.headers),
            body: Buffer.from(await response.arrayBuffer()),
          })
        },
      )

      await use(fakeKanbi)

      // Anything the fake doesn't implement is a test bug, not a silent pass
      // (as in test/setup.ts, which does the same for Vitest).
      if (unhandled.length > 0) {
        throw new Error(`The fake Kanbi API has no handler for:\n${unhandled.join('\n')}`)
      }
    },
    { auto: true },
  ],
})

/**
 * Runs the page's request through the fake's MSW handlers. In development
 * the app calls its own origin (the dev server would proxy /api), so the
 * request is re-addressed to where the fake answers.
 */
async function answerFromFake(fakeKanbi: FakeKanbi, route: Route): Promise<Response | undefined> {
  const request = route.request()
  const { pathname, search } = new URL(request.url())
  const body = request.postDataBuffer()
  return getResponse(
    fakeKanbi.handlers,
    new Request(`${FAKE_API_BASE_URL}${pathname}${search}`, {
      method: request.method(),
      headers: await request.allHeaders(),
      body: body === null ? null : new Uint8Array(body),
    }),
  )
}
