<template>
  <q-card flat bordered tag="article" class="board-task">
    <q-card-section class="q-pa-sm">
      <h3 class="text-body1 text-weight-medium q-my-none">{{ task.title }}</h3>
      <p v-if="task.description" data-task-preview class="board-task__preview q-mb-none q-mt-xs">
        {{ task.description }}
      </p>
    </q-card-section>
  </q-card>
</template>

<script setup lang="ts">
import type { Task } from '@/stores/board-store'

defineOptions({ name: 'BoardTask' })

defineProps<{ task: Task }>()
</script>

<style scoped lang="scss">
// A plain-text preview: the first two lines, faded and cut short, with the
// line breaks the user typed kept.
.board-task__preview {
  white-space: pre-line;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
  opacity: 0.65;
  font-size: 0.875rem;
  line-height: 1.35;
}
</style>
