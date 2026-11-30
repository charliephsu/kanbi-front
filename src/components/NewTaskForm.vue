<template>
  <form v-if="open" class="new-task-form column q-gutter-y-sm" @submit.prevent="submit">
    <q-input
      v-model="title"
      dense
      outlined
      autofocus
      label="Title"
      :error="errors.title !== null"
      :error-message="errors.title ?? undefined"
    />
    <q-input
      v-model="description"
      dense
      outlined
      autogrow
      type="textarea"
      label="Description"
      :error="errors.description !== null"
      :error-message="errors.description ?? undefined"
    />
    <div v-if="formError" role="alert" class="text-negative text-caption">{{ formError }}</div>
    <div class="row q-gutter-x-sm">
      <q-btn type="submit" color="primary" unelevated dense no-caps label="Add Task" />
      <q-btn flat dense no-caps label="Cancel" @click="cancel" />
    </div>
  </form>
  <q-btn
    v-else
    ref="addButton"
    flat
    dense
    no-caps
    align="left"
    label="Add a Task"
    @click="open = true"
  />
</template>

<script setup lang="ts">
import { nextTick, reactive, ref, useTemplateRef } from 'vue'
import type { QBtn } from 'quasar'
import { fieldErrorMessage, type ApiError } from '@/api/errors'
import { reportFailure } from '@/notify'
import { useBoardStore, type NewTask } from '@/stores/board-store'
import { isBlank, tooLongError } from '@/text-rules'

defineOptions({ name: 'NewTaskForm' })

const props = defineProps<{ columnId: number }>()

const boardStore = useBoardStore()
const addButton = useTemplateRef<QBtn>('addButton')
const open = ref(false)
const title = ref('')
const description = ref('')
const errors = reactive<{ title: string | null; description: string | null }>({
  title: null,
  description: null,
})
/** A problem the server reported that isn't about one of the fields. */
const formError = ref<string | null>(null)

/** `TaskCreate`'s limits in openapi.json. */
const MAX_TITLE_LENGTH = 200
const MAX_DESCRIPTION_LENGTH = 10_000

function checkFields(): boolean {
  errors.title = isBlank(title.value)
    ? 'Enter a title'
    : tooLongError(title.value, MAX_TITLE_LENGTH)
  errors.description = tooLongError(description.value, MAX_DESCRIPTION_LENGTH)
  return errors.title === null && errors.description === null
}

/** Empties and closes the form, and puts focus back on "Add a Task". */
async function closeForm() {
  title.value = ''
  description.value = ''
  errors.title = null
  errors.description = null
  formError.value = null
  open.value = false
  await nextTick()
  addButton.value?.$el.focus()
}

function cancel() {
  void closeForm()
}

/**
 * Shows why the server refused `typed`. If the form is closed, it reopens
 * with what was typed and the reasons beside the fields. If the user has
 * already reopened it for another Task, their new draft is kept and the
 * reasons are shown above it.
 */
function showServerErrors(error: ApiError, typed: NewTask) {
  const titleError = fieldErrorMessage(error, 'title')
  const descriptionError = fieldErrorMessage(error, 'description')
  const otherError =
    titleError === null && descriptionError === null
      ? (fieldErrorMessage(error, 'column_id') ?? error.detail)
      : null

  if (open.value) {
    const reasons = [titleError, descriptionError, otherError].filter((r) => r !== null)
    formError.value = `"${typed.title}" was not added: ${reasons.join('; ')}`
    return
  }
  title.value = typed.title
  description.value = typed.description ?? ''
  errors.title = titleError
  errors.description = descriptionError
  formError.value = otherError
  open.value = true
}

async function submit() {
  formError.value = null
  if (!checkFields()) return
  const typed: NewTask = {
    title: title.value,
    description: description.value === '' ? null : description.value,
  }
  void closeForm()
  try {
    await boardStore.createTask(props.columnId, typed)
  } catch (cause) {
    reportFailure(cause, { onValidation: (error) => showServerErrors(error, typed) })
  }
}
</script>
