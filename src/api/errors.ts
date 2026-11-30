/**
 * The one error shape the app works with, whatever went wrong on the way to
 * or from the Kanbi API.
 */

export type ApiErrorKind = 'unauthorized' | 'not-found' | 'validation' | 'network' | 'server'

/** A problem with one field of a request, such as `["body", "title"]`. */
export interface ApiFieldError {
  loc: (string | number)[]
  msg: string
}

export class ApiError extends Error {
  override readonly name = 'ApiError'

  constructor(
    readonly kind: ApiErrorKind,
    /** A message for people: the server's `detail`, or ours when it sent none. */
    readonly detail: string,
    readonly fieldErrors: ApiFieldError[] = [],
    /** The HTTP status, or `null` when no response arrived. */
    readonly status: number | null = null,
  ) {
    super(detail)
  }
}

/**
 * The server's message about one field of the request body, such as `name`,
 * or `null` when it named no such field.
 */
export function fieldErrorMessage(error: ApiError, field: string): string | null {
  const match = error.fieldErrors.find((fieldError) => fieldError.loc.at(-1) === field)
  return match?.msg ?? null
}

export const NETWORK_ERROR_DETAIL = "Can't reach the server"

/** Builds the app error for a response that arrived but wasn't a success. */
export function apiErrorFromResponse(status: number, body: unknown): ApiError {
  const { detail, fieldErrors } = readErrorBody(body)
  const meaning = meaningOf(status)
  return new ApiError(meaning.kind, detail ?? meaning.detail, fieldErrors, status)
}

/** Builds the app error for a request that got no response at all. */
export function apiErrorFromNetworkFailure(): ApiError {
  return new ApiError('network', NETWORK_ERROR_DETAIL)
}

/** What each special HTTP status means; anything else is a `server` error. */
const STATUS_MEANINGS: Partial<Record<number, { kind: ApiErrorKind; detail: string }>> = {
  401: { kind: 'unauthorized', detail: 'The API key was rejected' },
  404: { kind: 'not-found', detail: 'Not found' },
  422: { kind: 'validation', detail: 'The request was not valid' },
}

function meaningOf(status: number): { kind: ApiErrorKind; detail: string } {
  return (
    STATUS_MEANINGS[status] ?? {
      kind: 'server',
      detail: `The server answered with an error (HTTP ${status})`,
    }
  )
}

/**
 * Reads both error shapes the API uses:
 * - `ErrorResponse`: `{ detail: string, errors: FieldError[] }` (most endpoints)
 * - `HTTPValidationError`: `{ detail: ValidationError[] }` (FastAPI's own 422,
 *   used by `GET` and `DELETE /tasks/{id}`)
 * Anything else (an HTML error page, plain text) leaves `detail` unset.
 */
function readErrorBody(body: unknown): { detail: string | null; fieldErrors: ApiFieldError[] } {
  if (!isRecord(body)) return { detail: null, fieldErrors: [] }

  if (Array.isArray(body.detail)) {
    const fieldErrors = toFieldErrors(body.detail)
    const detail = fieldErrors.map((error) => error.msg).join('; ')
    return { detail: detail === '' ? null : detail, fieldErrors }
  }

  return {
    detail: typeof body.detail === 'string' && body.detail !== '' ? body.detail : null,
    fieldErrors: Array.isArray(body.errors) ? toFieldErrors(body.errors) : [],
  }
}

function toFieldErrors(items: unknown[]): ApiFieldError[] {
  return items.flatMap((item) => {
    if (!isRecord(item) || typeof item.msg !== 'string' || !Array.isArray(item.loc)) return []
    const loc = item.loc.filter(
      (part): part is string | number => typeof part === 'string' || typeof part === 'number',
    )
    return [{ loc, msg: item.msg }]
  })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
