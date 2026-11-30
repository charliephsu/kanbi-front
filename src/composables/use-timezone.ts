import { useSettingsStore } from '@/stores/settings-store'
import { formatTimestamp } from '@/time'

/**
 * Shows API timestamps in the Timezone. Nothing is guessed from the browser:
 * until the Timezone has loaded, a timestamp shows as "…".
 */
export function useTimezone() {
  const settingsStore = useSettingsStore()

  /** Loads the Timezone if it isn't held yet, such as after a failed load. */
  function ensureTimezone(): Promise<void> {
    return settingsStore.ensureSettings()
  }

  function formatInTimezone(iso: string): string {
    const { timezone } = settingsStore
    return timezone === null ? '…' : formatTimestamp(iso, timezone)
  }

  return { ensureTimezone, formatInTimezone }
}
