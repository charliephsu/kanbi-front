import { setupServer } from 'msw/node'
import { FakeKanbi } from './fake-kanbi'

export * from './fake-kanbi'
export * from './constants'

/** The one fake Kanbi API that every test in a file talks to. */
export const fakeKanbi = new FakeKanbi()

/** The MSW server that routes the app's requests to `fakeKanbi`. */
export const fakeKanbiServer = setupServer(...fakeKanbi.handlers)
