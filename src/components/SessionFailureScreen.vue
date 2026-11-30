<template>
  <q-layout view="hHh lpR fFf">
    <q-page-container>
      <q-page class="column flex-center q-pa-lg text-center">
        <q-icon :name="screen.icon" size="4em" color="negative" />
        <h1 class="text-h5 q-mb-sm">{{ screen.title }}</h1>
        <p class="text-body1 q-mb-lg">{{ screen.hint }}</p>
        <q-btn color="primary" label="Retry" @click="emit('retry')" />
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NETWORK_ERROR_DETAIL } from '@/api/errors'
import type { SessionFailure } from '@/stores/session-store'

defineOptions({ name: 'SessionFailureScreen' })

const props = defineProps<{ failure: SessionFailure }>()
const emit = defineEmits<{ retry: [] }>()

const SCREENS: Record<SessionFailure, { icon: string; title: string; hint: string }> = {
  'key-rejected': {
    icon: 'key_off',
    title: 'The API key in .env was rejected',
    hint: 'Check API_KEY in .env, restart the app, then retry.',
  },
  'server-unreachable': {
    icon: 'cloud_off',
    title: NETWORK_ERROR_DETAIL,
    hint: 'Check that the Kanbi server is running and that API_BASE_URL in .env points at it.',
  },
}

const screen = computed(() => SCREENS[props.failure])
</script>
