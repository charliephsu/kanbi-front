<template>
  <q-dialog :model-value="openTaskId !== null" @hide="closeTask">
    <q-card class="task-dialog" aria-labelledby="task-dialog-heading">
      <q-card-section class="row items-center no-wrap q-pb-none">
        <h2 id="task-dialog-heading" class="text-h6 q-my-none col">Task</h2>
        <q-btn v-close-popup flat round dense icon="close" aria-label="Close" />
      </q-card-section>

      <q-card-section v-if="task" class="column q-gutter-y-md">
        <q-input
          v-model="title"
          outlined
          label="Title"
          :error="errors.title !== null"
          :error-message="errors.title ?? undefined"
        />
        <q-input
          v-model="description"
          outlined
          autogrow
          type="textarea"
          label="Description"
          :error="errors.description !== null"
          :error-message="errors.description ?? undefined"
        />
        <div v-if="formError" role="alert" class="text-negative text-caption">{{ formError }}</div>
        <dl class="task-dialog__facts q-my-none text-body2">
          <div>
            <dt>Column</dt>
            <dd>{{ columnName }}</dd>
          </div>
          <div>
            <dt>Created</dt>
            <dd>{{ formatInTimezone(task.created_at) }}</dd>
          </div>
          <div>
            <dt>Modified</dt>
            <dd>{{ formatInTimezone(task.modified_at) }}</dd>
          </div>
        </dl>
      </q-card-section>

      <q-card-actions v-if="task && confirmingDelete" align="right">
        <span class="q-mr-auto q-pl-sm text-weight-medium">Delete this Task?</span>
        <q-btn flat no-caps label="Keep" @click="confirmingDelete = false" />
        <q-btn color="negative" unelevated no-caps label="Delete Task" @click="confirmDelete" />
      </q-card-actions>
      <q-card-actions v-else-if="task" align="right">
        <q-btn
          flat
          no-caps
          color="negative"
          label="Delete"
          class="q-mr-auto"
          @click="confirmingDelete = true"
        />
        <q-btn color="primary" unelevated no-caps label="Save" @click="save" />
      </q-card-actions>

      <q-card-section v-else role="status" class="row flex-center">
        <q-spinner size="2em" color="primary" />
        <span class="q-ml-sm">Loading Task…</span>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ApiError, fieldErrorMessage } from '@/api/errors'
import { useOpenTask } from '@/composables/use-open-task'
import { useTimezone } from '@/composables/use-timezone'
import { reportFailure, showErrorToast } from '@/notify'
import { useBoardStore, type Task, type TaskChanges } from '@/stores/board-store'
import {
  descriptionToSend,
  hasFieldErrors,
  taskFieldErrors,
  type TaskFieldErrors,
} from '@/task-fields'

defineOptions({ name: 'TaskDialog' })

const emit = defineEmits<{
  /** The open Task was saved or deleted, so a Task List showing it should refresh. */
  changed: []
}>()

const boardStore = useBoardStore()
const { ensureTimezone, formatInTimezone } = useTimezone()
const { openTaskId, hasTaskParameter, closeTask } = useOpenTask()

/** The Task as the server last gave it. */
const task = ref<Task | null>(null)
const title = ref('')
const description = ref('')
const errors = reactive<TaskFieldErrors>({
  title: null,
  description: null,
})
/** A problem the server reported that isn't about one of the fields. */
const formError = ref<string | null>(null)
const confirmingDelete = ref(false)

const columnName = computed(
  () => boardStore.board?.columns.find((column) => column.id === task.value?.column_id)?.name ?? '',
)

function show(loaded: Task) {
  task.value = loaded
  title.value = loaded.title
  description.value = loaded.description ?? ''
  errors.title = null
  errors.description = null
  formError.value = null
  confirmingDelete.value = false
}

function checkFields(): boolean {
  Object.assign(errors, taskFieldErrors(title.value, description.value))
  return !hasFieldErrors(errors)
}

/** The fields that differ from the Task as the server last gave it. */
function changedFields(saved: Task): TaskChanges {
  const changes: TaskChanges = {}
  if (title.value !== saved.title) changes.title = title.value
  const newDescription = descriptionToSend(description.value)
  if (newDescription !== saved.description) changes.description = newDescription
  return changes
}

async function save() {
  const saved = task.value
  formError.value = null
  if (saved === null || !checkFields()) return
  const changes = changedFields(saved)
  if (Object.keys(changes).length === 0) return

  try {
    const edited = await boardStore.editTask(saved.id, changes)
    if (task.value?.id === edited.id) show(edited)
    emit('changed')
  } catch (cause) {
    reportFailure(cause, {
      onValidation: (error) => {
        errors.title = fieldErrorMessage(error, 'title')
        errors.description = fieldErrorMessage(error, 'description')
        if (errors.title === null && errors.description === null) formError.value = error.detail
      },
    })
  }
}

/** Says the Task in the URL can't be shown, and takes it out of the URL. */
function taskNotFound() {
  showErrorToast('Task not found')
  void closeTask()
}

watch(
  [openTaskId, hasTaskParameter],
  async ([taskId, hasParameter]) => {
    task.value = null
    if (taskId === null) {
      if (hasParameter) taskNotFound()
      return
    }
    // If the Timezone failed to load earlier, try again, so times don't stay "…".
    void ensureTimezone()
    try {
      const loaded = await boardStore.fetchTask(taskId)
      if (openTaskId.value === taskId) show(loaded)
    } catch (cause) {
      if (!(cause instanceof ApiError)) throw cause
      // 401, network and server errors are handled app-wide.
      if (cause.kind === 'not-found' || cause.kind === 'validation') taskNotFound()
    }
  },
  { immediate: true },
)

async function confirmDelete() {
  const doomed = task.value
  if (doomed === null) return
  void closeTask()
  try {
    await boardStore.deleteTask(doomed.id)
    emit('changed')
  } catch (cause) {
    reportFailure(cause)
  }
}
</script>

<style scoped lang="scss">
.task-dialog {
  width: 560px;
  max-width: 90vw;
}

.task-dialog__facts {
  display: grid;
  grid-template-columns: repeat(3, auto);
  gap: 8px 24px;

  dt {
    opacity: 0.65;
    font-size: 0.75rem;
  }

  dd {
    margin: 0;
  }
}
</style>
