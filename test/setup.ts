import { afterAll, afterEach, beforeAll } from 'vitest'
import { fakeKanbi, fakeKanbiServer } from './fake-kanbi'
import { unmountAll } from './harness'

beforeAll(() => {
  // Anything the fake doesn't implement is a test bug, not a silent pass.
  fakeKanbiServer.listen({ onUnhandledFrame: 'error' })
})

afterEach(() => {
  unmountAll()
  fakeKanbiServer.resetHandlers()
  fakeKanbi.reset()
})

afterAll(() => {
  fakeKanbiServer.close()
})
