/**
 * The single typed client for the Kanbi API. Every request carries the API
 * key, and every failure comes out as an `ApiError`.
 */
import createClient from 'openapi-fetch'
import type { components, paths } from './schema'
import { ApiError, apiErrorFromNetworkFailure, apiErrorFromResponse } from './errors'

export type Schemas = components['schemas']

export const kanbiClient = createClient<paths>({
  // Empty in development, where the dev server proxies /api to the backend.
  baseUrl: import.meta.env.API_BASE_URL,
  headers: { 'X-API-Key': import.meta.env.API_KEY },
  // Look up `fetch` on every request rather than once at start-up, so that
  // anything installed later (such as a test's fake backend) is honoured.
  fetch: (request) => globalThis.fetch(request),
})

type ClientResult<Data> =
  | { data: Data; error?: never; response: Response }
  | { data?: never; error: unknown; response: Response }

/** Hears about every failed request, whatever part of the app sent it. */
export type ApiErrorListener = (error: ApiError) => void

const apiErrorListeners = new Set<ApiErrorListener>()

/**
 * Calls `listener` with every `ApiError` that `unwrap()` throws, before the
 * caller sees it. Returns a function that stops listening.
 */
export function onApiError(listener: ApiErrorListener): () => void {
  apiErrorListeners.add(listener)
  return () => apiErrorListeners.delete(listener)
}

/**
 * Waits for a client call and returns its data, or throws an `ApiError`.
 *
 * @example const board = await unwrap(kanbiClient.GET('/api/v1/board'))
 */
export async function unwrap<Data>(call: Promise<ClientResult<Data>>): Promise<Data> {
  try {
    return await settle(call)
  } catch (cause) {
    if (cause instanceof ApiError) apiErrorListeners.forEach((listener) => listener(cause))
    throw cause
  }
}

async function settle<Data>(call: Promise<ClientResult<Data>>): Promise<Data> {
  let result: ClientResult<Data>
  try {
    result = await call
  } catch (cause) {
    // fetch rejects with a TypeError when no response arrived at all.
    if (cause instanceof TypeError) throw apiErrorFromNetworkFailure()
    // Anything else (an unreadable body, a bug) is not the network's fault.
    throw new ApiError('server', cause instanceof Error ? cause.message : 'Something went wrong')
  }

  if (result.error !== undefined || !result.response.ok) {
    throw apiErrorFromResponse(result.response.status, result.error)
  }
  return result.data as Data
}
