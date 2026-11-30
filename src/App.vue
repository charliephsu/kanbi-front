<template>
  <SessionFailureScreen v-if="failure" :failure="failure" @retry="session.clear()" />
  <router-view v-else />
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { Notify } from 'quasar'
import { onBeforeUnmount } from 'vue'
import { onApiError } from '@/api/client'
import SessionFailureScreen from '@/components/SessionFailureScreen.vue'
import { useSessionStore } from '@/stores/session-store'

defineOptions({ name: 'App' })

const session = useSessionStore()
const { failure } = storeToRefs(session)

// Every failed request passes through here, and this is the one place that
// decides what each kind of failure does to the app as a whole. A 404 or 422
// means something only to the page that sent the request, so it's left there.
const stopListening = onApiError((error) => {
  switch (error.kind) {
    case 'unauthorized':
      session.fail('key-rejected')
      break
    case 'network':
      session.fail('server-unreachable')
      break
    case 'server':
      Notify.create({ type: 'negative', message: error.detail })
      break
  }
})
onBeforeUnmount(stopListening)
</script>
