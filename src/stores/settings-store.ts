import { defineStore } from 'pinia'
import { ref } from 'vue'
import { kanbiClient, unwrap } from '@/api/client'
import { ApiError } from '@/api/errors'

/** Holds the Settings: the Timezone every date and time in the app is shown in. */
export const useSettingsStore = defineStore('settings', () => {
  /** The Timezone (an IANA zone name) as the server holds it, or null until it has loaded. */
  const timezone = ref<string | null>(null)
  /** Whether the last attempt to load the Settings failed. */
  const loadFailed = ref(false)

  /**
   * Loads the Settings from the server. A failed load is recorded in
   * `loadFailed`; its reason is shown app-wide (a rejected key, an
   * unreachable server, or a toast for a server error).
   */
  async function fetchSettings(): Promise<void> {
    try {
      const settings = await unwrap(kanbiClient.GET('/api/v1/settings'))
      timezone.value = settings.timezone
      loadFailed.value = false
    } catch (cause) {
      if (!(cause instanceof ApiError)) throw cause
      loadFailed.value = true
    }
  }

  /** Loads the Settings unless they're already held. */
  async function ensureSettings(): Promise<void> {
    if (timezone.value === null) await fetchSettings()
  }

  // Only the newest change may roll back, so an older failure never undoes a later choice.
  let latestChange = 0

  /**
   * Changes the Timezone at once, so every timestamp re-renders, and saves
   * it. If the server refuses, the old Timezone comes back (unless a later
   * change has been made since) and the error is rethrown.
   */
  async function setTimezone(next: string): Promise<void> {
    const changeId = ++latestChange
    const previous = timezone.value
    timezone.value = next
    try {
      const saved = await unwrap(
        kanbiClient.PATCH('/api/v1/settings', { body: { timezone: next } }),
      )
      if (changeId === latestChange) timezone.value = saved.timezone
    } catch (cause) {
      if (changeId === latestChange) timezone.value = previous
      throw cause
    }
  }

  return { timezone, loadFailed, fetchSettings, ensureSettings, setTimezone }
})
