import { Notify } from 'quasar'
import { ApiError } from '@/api/errors'

/** Shows a toast saying what went wrong, such as the server's `detail`. */
export function showErrorToast(message: string): void {
  Notify.create({ type: 'negative', message })
}

/**
 * Tells the user why a change they made failed, from the component that made
 * it. A 422 goes to `onValidation`, to be shown beside the fields, or is a
 * toast with `detail` when there are no fields to show it by; a 404 is a
 * toast. Server errors, a rejected key and an unreachable server are already
 * handled app-wide (see App.vue), so nothing more is done for them here.
 */
export function reportFailure(
  cause: unknown,
  {
    onValidation = (error) => showErrorToast(error.detail),
  }: {
    onValidation?: (error: ApiError) => void
  } = {},
): void {
  if (!(cause instanceof ApiError)) throw cause
  if (cause.kind === 'validation') onValidation(cause)
  else if (cause.kind === 'not-found') showErrorToast(cause.detail)
}
