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
    <div class="column no-wrap q-gutter-y-sm">
      <BoardTask v-for="task in column.tasks" :key="task.id" :task="task" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import BoardTask from './BoardTask.vue'
import { ApiError, fieldErrorMessage } from '@/api/errors'
import { showErrorToast } from '@/notify'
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

/** Reopens the field on a 422 so the name can be fixed; otherwise toasts. */
function handleRenameFailure(cause: unknown, rejectedName: string) {
  if (!(cause instanceof ApiError)) throw cause
  if (cause.kind === 'validation') {
    draftName.value = rejectedName
    nameError.value = fieldErrorMessage(cause, 'name') ?? cause.detail
    renaming.value = true
  } else if (cause.kind === 'not-found') {
    showErrorToast(cause.detail)
  }
  // Server errors, a rejected key and an unreachable server are handled app-wide.
}

const MAX_COLUMN_NAME_LENGTH = 50

/** Why the server would refuse this name, or `null` when it's fine. */
function columnNameError(name: string): string | null {
  if (name.trim() === '') return 'Enter a name for the Column'
  // Count characters as the server does (code points), so an emoji is one.
  const length = [...name].length
  if (length > MAX_COLUMN_NAME_LENGTH) {
    return `Use ${MAX_COLUMN_NAME_LENGTH} characters or fewer (this is ${length})`
  }
  return null
}
</script>

<style scoped lang="scss">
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
