import { defineStore } from 'pinia'
import { ref } from 'vue'

/** A failure that stops the whole app until the user retries. */
export type SessionFailure = 'key-rejected' | 'server-unreachable'

/** Whether the app can talk to the Kanbi API at all. */
export const useSessionStore = defineStore('session', () => {
  const failure = ref<SessionFailure | null>(null)

  /** Stops the app with `next`. A rejected key outranks an unreachable server. */
  function fail(next: SessionFailure): void {
    if (failure.value !== 'key-rejected') failure.value = next
  }

  /** Clears the failure, so the current page mounts and loads again. */
  function clear(): void {
    failure.value = null
  }

  return { failure, fail, clear }
})
