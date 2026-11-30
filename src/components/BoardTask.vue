<template>
  <q-card
    flat
    bordered
    tag="article"
    class="board-task"
    :data-task-id="task.id"
    :data-placeholder="isPlaceholder(task) || undefined"
  >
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
      <q-btn
        flat
        round
        dense
        size="sm"
        icon="drive_file_move"
        class="board-task__move"
        :aria-label="`Move ${task.title} to…`"
        :disable="isPlaceholder(task)"
      >
        <q-menu role="menu" :aria-label="`Move ${task.title} to`">
          <q-list dense>
            <q-item
              v-for="column in columns"
              :key="column.id"
              v-close-popup
              clickable
              role="menuitem"
              @click="moveTo(column.id)"
            >
              <q-item-section>{{ column.name }}</q-item-section>
            </q-item>
          </q-list>
        </q-menu>
      </q-btn>
      <p v-if="task.description" data-task-preview class="board-task__preview q-mb-none q-mt-xs">
        {{ task.description }}
      </p>
    </q-card-section>
  </q-card>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useOpenTask } from '@/composables/use-open-task'
import { reportFailure } from '@/notify'
import { isPlaceholder, useBoardStore, type Task } from '@/stores/board-store'

defineOptions({ name: 'BoardTask' })

const props = defineProps<{ task: Task }>()

const { openTask } = useOpenTask()
const boardStore = useBoardStore()
const columns = computed(() => boardStore.board?.columns ?? [])

/** Moves this Task to the bottom of a Column. */
async function moveTo(columnId: number) {
  try {
    await boardStore.moveTask(props.task.id, columnId)
  } catch (cause) {
    reportFailure(cause)
  }
}
</script>

<style scoped lang="scss">
.board-task {
  position: relative;
}

// Above the stretched open button, so it gets its own clicks.
.board-task__move {
  position: absolute;
  top: 4px;
  right: 4px;
  z-index: 1;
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
