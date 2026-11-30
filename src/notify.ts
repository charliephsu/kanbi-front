import { Notify } from 'quasar'

/** Shows a toast saying what went wrong, such as the server's `detail`. */
export function showErrorToast(message: string): void {
  Notify.create({ type: 'negative', message })
}
