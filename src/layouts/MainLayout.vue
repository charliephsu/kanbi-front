<template>
  <q-layout view="hHh lpR fFf">
    <q-header elevated>
      <q-toolbar>
        <q-toolbar-title shrink class="text-weight-bold">Kanbi</q-toolbar-title>
        <nav aria-label="Main">
          <q-tabs inline-label shrink stretch>
            <q-route-tab :to="{ name: 'board' }" exact icon="view_kanban" label="Board" />
            <q-route-tab :to="{ name: 'task-list' }" icon="list_alt" label="Task List" />
            <q-route-tab :to="{ name: 'settings' }" icon="settings" label="Settings" />
          </q-tabs>
        </nav>
      </q-toolbar>
    </q-header>

    <q-page-container>
      <router-view />
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useTimezone } from '@/composables/use-timezone'

defineOptions({ name: 'MainLayout' })

const { ensureTimezone } = useTimezone()

// Every page shows times in the Timezone, so load it once for the whole app.
onMounted(() => void ensureTimezone())
</script>
