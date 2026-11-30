/**
 * The rules for a Task's title and description, as `TaskCreate` and
 * `TaskEdit` in openapi.json state them, shared by every form that edits them.
 */
import { isBlank, tooLongError } from '@/text-rules'

const MAX_TITLE_LENGTH = 200
const MAX_DESCRIPTION_LENGTH = 10_000

/** Why the server would refuse each field, or `null` for a field that's fine. */
export interface TaskFieldErrors {
  title: string | null
  description: string | null
}

export function taskFieldErrors(title: string, description: string): TaskFieldErrors {
  return {
    title: isBlank(title) ? 'Enter a title' : tooLongError(title, MAX_TITLE_LENGTH),
    description: tooLongError(description, MAX_DESCRIPTION_LENGTH),
  }
}

export function hasFieldErrors(errors: TaskFieldErrors): boolean {
  return errors.title !== null || errors.description !== null
}

/** The description as the API takes it: an empty field means no description. */
export function descriptionToSend(text: string): string | null {
  return text === '' ? null : text
}
