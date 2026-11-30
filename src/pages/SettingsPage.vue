<template>
  <q-page class="q-pa-md">
    <h1 class="text-h5 q-my-none q-mb-md">Settings</h1>

    <div v-if="timezone === null && loadFailed" class="column items-start q-gutter-sm">
      <div class="text-h6">The Settings couldn't be loaded</div>
      <q-btn color="primary" label="Retry" @click="settingsStore.fetchSettings()" />
    </div>

    <div v-else-if="timezone === null" role="status" class="row items-center q-gutter-sm">
      <q-spinner size="1.5em" color="primary" />
      <span>Loading Settings…</span>
    </div>

    <q-select
      v-else
      :model-value="timezone"
      :options="filteredZones"
      label="Timezone"
      hint="Every date and time in the app is shown in this Timezone."
      outlined
      use-input
      fill-input
      hide-selected
      input-debounce="0"
      class="settings-page__timezone"
      @filter="filterZones"
      @update:model-value="changeTimezone"
    />
  </q-page>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { onMounted, ref } from 'vue'
import { reportFailure } from '@/notify'
import { useSettingsStore } from '@/stores/settings-store'

defineOptions({ name: 'SettingsPage' })

const settingsStore = useSettingsStore()
const { timezone, loadFailed } = storeToRefs(settingsStore)

/**
 * Every IANA zone this browser knows, plus UTC: the API's default, which
 * some runtimes leave out of the list.
 */
const ALL_ZONES = [...new Set(['UTC', ...Intl.supportedValuesOf('timeZone')])]
const filteredZones = ref<string[]>(ALL_ZONES)

function filterZones(typed: string, update: (apply: () => void) => void) {
  update(() => {
    const needle = typed.trim().toLowerCase()
    filteredZones.value = ALL_ZONES.filter((zone) => zone.toLowerCase().includes(needle))
  })
}

async function changeTimezone(next: string) {
  if (next === timezone.value) return
  try {
    await settingsStore.setTimezone(next)
  } catch (cause) {
    reportFailure(cause)
  }
}

// Always ask the server, so the page shows the Timezone exactly as it is stored.
onMounted(() => void settingsStore.fetchSettings())
</script>

<style scoped lang="scss">
.settings-page__timezone {
  max-width: 420px;
}
</style>
