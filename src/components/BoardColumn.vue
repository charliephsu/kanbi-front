<template>
  <section
    data-column
    class="board-column column no-wrap q-pa-sm rounded-borders"
    :aria-labelledby="headingId"
  >
    <h2 :id="headingId" class="text-subtitle1 text-weight-medium q-my-none q-px-xs q-pb-sm">
      <q-input
        v-if="renaming"
        v-model="draftName"
        dense
        outlined
        autofocus
        aria-label="Column name"
        :error="nameError !== null"
        :error-message="nameError ?? undefined"
        @keydown.enter.prevent="saveName({ fromKeyboard: true })"
        @keydown.esc.prevent="cancelRename"
        @blur="saveName({ fromKeyboard: false })"
      />
      <button
        v-else
        ref="nameButton"
        type="button"
        class="board-column__name"
        title="Rename this Column"
        @click="startRenaming"
      >
        {{ column.name }}
      </button>
    </h2>
    <!--
      Every Column's Tasks are in one sortable group, so a Task can be
      dragged within and between Columns. The Tasks shown come from the store
      and are never changed by the library: a drop becomes one Move (onDrop).
    -->
    <VueDraggable
      :model-value="column.tasks"
      group="tasks"
      draggable="[data-task-id]:not([data-placeholder])"
      :delay="TOUCH_HOLD_MS"
      :delay-on-touch-only="true"
      :data-column-id="column.id"
      class="board-column__tasks column no-wrap q-gutter-y-sm"
      @end="onDrop"
    >
      <BoardTask v-for="task in column.tasks" :key="task.id" :task="task" />
    </VueDraggable>
    <NewTaskForm class="q-mt-sm" :column-id="column.id" />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { VueDraggable, type SortableEvent } from 'vue-draggable-plus'
import BoardTask from './BoardTask.vue'
import NewTaskForm from './NewTaskForm.vue'
import { fieldErrorMessage } from '@/api/errors'
import { reportFailure } from '@/notify'
import { isBlank, tooLongError } from '@/text-rules'
import { useBoardStore, type Column } from '@/stores/board-store'

defineOptions({ name: 'BoardColumn' })

const props = defineProps<{ column: Column }>()

const boardStore = useBoardStore()
const headingId = computed(() => `column-${props.column.id}-heading`)

const nameButton = useTemplateRef<HTMLButtonElement>('nameButton')
const renaming = ref(false)
const draftName = ref('')
const nameError = ref<string | null>(null)

function startRenaming() {
  draftName.value = props.column.name
  nameError.value = null
  renaming.value = true
}

/**
 * Closes the field. After Enter or Escape, focus goes back to the header so a
 * keyboard user keeps their place; after a click elsewhere it stays put.
 */
async function closeField({ fromKeyboard }: { fromKeyboard: boolean }) {
  renaming.value = false
  if (!fromKeyboard) return
  await nextTick()
  nameButton.value?.focus()
}

function cancelRename() {
  void closeField({ fromKeyboard: true })
}

async function saveName({ fromKeyboard }: { fromKeyboard: boolean }) {
  // Enter closes the field, and the blur that follows must not save again.
  if (!renaming.value) return
  const name = draftName.value
  nameError.value = columnNameError(name)
  if (nameError.value !== null) return

  void closeField({ fromKeyboard })
  if (name === props.column.name) return
  try {
    await boardStore.renameColumn(props.column.id, name)
  } catch (cause) {
    handleRenameFailure(cause, name)
  }
}

/** Reopens the field on a 422 so the name can be fixed. */
function handleRenameFailure(cause: unknown, rejectedName: string) {
  reportFailure(cause, {
    onValidation: (error) => {
      draftName.value = rejectedName
      nameError.value = fieldErrorMessage(error, 'name') ?? error.detail
      renaming.value = true
    },
  })
}

/**
 * On a touch screen a drag starts after holding a Task this long, so a quick
 * swipe still scrolls the Board.
 */
const TOUCH_HOLD_MS = 150

/** Turns a drop (in this Column or another) into one Move to the dropped Position. */
async function onDrop(event: SortableEvent) {
  const taskId = Number(event.item.dataset.taskId)
  const toColumnId = Number(event.to.dataset.columnId)
  const position = event.newDraggableIndex
  if (Number.isNaN(taskId) || Number.isNaN(toColumnId) || position === undefined) return
  if (toColumnId === props.column.id && position === event.oldDraggableIndex) return
  try {
    await boardStore.moveTask(taskId, toColumnId, position)
  } catch (cause) {
    reportFailure(cause)
  }
}

const MAX_COLUMN_NAME_LENGTH = 50

/** Why the server would refuse this name, or `null` when it's fine. */
function columnNameError(name: string): string | null {
  if (isBlank(name)) return 'Enter a name for the Column'
  return tooLongError(name, MAX_COLUMN_NAME_LENGTH)
}
</script>

<style scoped lang="scss">
// Room to drop into an empty Column.
.board-column__tasks {
  min-height: 48px;
}

.board-column {
  width: 280px;
  flex: 0 0 280px;
  background: rgba(0, 0, 0, 0.04);
}

.body--dark .board-column {
  background: rgba(255, 255, 255, 0.06);
}

// The name looks like a heading but works as a button: click or Enter renames.
.board-column__name {
  all: unset;
  display: block;
  width: 100%;
  cursor: text;
  border-radius: 4px;

  &:hover {
    background: rgba(127, 127, 127, 0.12);
  }

  &:focus-visible {
    outline: 2px solid var(--q-primary);
    outline-offset: 2px;
  }
}
</style>
