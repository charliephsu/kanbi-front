<template>
  <q-card flat bordered tag="article" class="board-task">
    <q-card-section class="q-pa-sm">
      <h3 class="text-body1 text-weight-medium q-my-none">
        <!-- A Task still being created can't be opened until the server has it. -->
        <button
          type="button"
          class="board-task__open"
          :disabled="isPlaceholder(task)"
          @click="openTask(task.id)"
        >
          {{ task.title }}
        </button>
      </h3>
      <p v-if="task.description" data-task-preview class="board-task__preview q-mb-none q-mt-xs">
        {{ task.description }}
      </p>
    </q-card-section>
  </q-card>
</template>

<script setup lang="ts">
import { useOpenTask } from '@/composables/use-open-task'
import { isPlaceholder, type Task } from '@/stores/board-store'

defineOptions({ name: 'BoardTask' })

defineProps<{ task: Task }>()

const { openTask } = useOpenTask()
</script>

<style scoped lang="scss">
.board-task {
  position: relative;
}

// The title is the button that opens the Task, stretched over the whole Task
// so a click anywhere on it opens it too.
.board-task__open {
  all: unset;
  cursor: pointer;

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }

  &:focus-visible::after {
    outline: 2px solid var(--q-primary);
    outline-offset: 2px;
  }
}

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
