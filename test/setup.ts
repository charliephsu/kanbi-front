import { Notify } from 'quasar'
import { afterAll, afterEach, beforeAll, expect, vi } from 'vitest'
import { fakeKanbi, fakeKanbiServer } from './fake-kanbi'
import { toastsOnScreen, unmountAll } from './harness'

beforeAll(() => {
  // Anything the fake doesn't implement is a test bug, not a silent pass.
  fakeKanbiServer.listen({ onUnhandledFrame: 'error' })
  // Toasts are global and outlive the app that showed them. Short-lived
  // toasts, waited out after each test, mean no test sees another's toast.
  Notify.setDefaults({ timeout: TOAST_TIMEOUT_MS })
})

const TOAST_TIMEOUT_MS = 300

afterEach(async () => {
  unmountAll()
  fakeKanbiServer.resetHandlers()
  fakeKanbi.reset()
  await vi.waitFor(() => expect(toastsOnScreen()).toBe(''), { timeout: 5 * TOAST_TIMEOUT_MS })
})

afterAll(() => {
  fakeKanbiServer.close()
})
