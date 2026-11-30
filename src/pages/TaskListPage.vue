<template>
  <q-page class="q-pa-md column q-gutter-y-md">
    <h1 class="text-h5 q-my-none">Task List</h1>

    <div class="row q-col-gutter-md items-center">
      <q-input
        v-model="searchText"
        class="col-12 col-sm-6"
        dense
        outlined
        clearable
        label="Search"
        @clear="searchText = ''"
      >
        <template #prepend><q-icon name="search" /></template>
      </q-input>
      <q-select
        class="col-12 col-sm-4"
        dense
        outlined
        emit-value
        map-options
        label="Column"
        :model-value="query.columnId"
        :options="columnOptions"
        @update:model-value="(columnId: number | null) => setQuery({ columnId })"
      />
    </div>

    <div class="row q-col-gutter-md">
      <q-input
        v-for="field in dateFields"
        :key="field.key"
        class="col-6 col-md-3"
        type="date"
        dense
        outlined
        stack-label
        clearable
        :label="field.label"
        :model-value="query[field.key] ?? ''"
        @update:model-value="(day) => setDay(field.key, day)"
      />
    </div>

    <div v-if="page" class="text-body2">{{ totalLabel }}</div>

    <q-table
      flat
      bordered
      row-key="id"
      :rows="page?.items ?? []"
      :columns="taskListHeaders"
      :loading="loading"
      :pagination="pagination"
      :rows-per-page-options="[...PAGE_SIZES]"
      binary-state-sort
      rows-per-page-label="Tasks per page"
      @request="onRequest"
      @update:pagination="keepPaginationControlled"
    >
      <template #body="props">
        <q-tr
          :props="props"
          tabindex="0"
          class="task-list__row"
          @click="openTask(props.row.id)"
          @keydown.enter="openTask(props.row.id)"
        >
          <q-td v-for="col in props.cols" :key="col.name" :props="props">{{ col.value }}</q-td>
        </q-tr>
      </template>
      <template #no-data>
        <div v-if="loadFailed" class="full-width row flex-center q-gutter-md q-pa-md">
          <span class="text-body1">The Task List couldn't be loaded</span>
          <q-btn color="primary" label="Retry" @click="refresh" />
        </div>
        <div v-else class="full-width row flex-center q-pa-md text-body1">No Tasks match</div>
      </template>
    </q-table>

    <TaskDialog @changed="refresh" />
  </q-page>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { QTableColumn, QTableProps } from 'quasar'
import TaskDialog from '@/components/TaskDialog.vue'
import { useOpenTask } from '@/composables/use-open-task'
import { useTaskList } from '@/composables/use-task-list'
import {
  PAGE_SIZES,
  useTaskListQuery,
  type DateBoundKey,
  type TaskListQuery,
  type TaskSort,
} from '@/composables/use-task-list-query'
import { useTimezone } from '@/composables/use-timezone'
import { useBoardStore, type Task } from '@/stores/board-store'

defineOptions({ name: 'TaskListPage' })

const boardStore = useBoardStore()
const { query, setQuery } = useTaskListQuery()
const { page, loading, loadFailed, refresh } = useTaskList(query)
const { openTask } = useOpenTask()
const { formatInTimezone } = useTimezone()

const columnNames = computed(
  () => new Map(boardStore.columns.map((column) => [column.id, column.name])),
)

const columnOptions = computed(() => [
  { label: 'Every Column', value: null },
  ...boardStore.columns.map((column) => ({ label: column.name, value: column.id })),
])

const taskListHeaders: QTableColumn<Task>[] = [
  { name: 'title', label: 'Title', field: 'title', align: 'left', sortable: true },
  {
    name: 'column',
    sortable: true,
    label: 'Column',
    field: (task) => columnNames.value.get(task.column_id) ?? '',
    align: 'left',
  },
  {
    name: 'created_at',
    label: 'Created',
    sortable: true,
    field: 'created_at',
    format: (iso: string) => formatInTimezone(iso),
    align: 'left',
  },
  {
    name: 'modified_at',
    label: 'Modified',
    sortable: true,
    field: 'modified_at',
    format: (iso: string) => formatInTimezone(iso),
    align: 'left',
  },
]

/** The date range pickers. Each picks a calendar day in the Timezone, or none. */
const dateFields: { key: DateBoundKey; label: string }[] = [
  { key: 'createdFrom', label: 'Created from' },
  { key: 'createdTo', label: 'Created to' },
  { key: 'modifiedFrom', label: 'Modified from' },
  { key: 'modifiedTo', label: 'Modified to' },
]

/** A day picked or cleared (the field gives '' or null when cleared). */
function setDay(key: DateBoundKey, day: string | number | null) {
  const changes: Partial<TaskListQuery> = { [key]: day === null || day === '' ? null : String(day) }
  void setQuery(changes)
}

/** Wait this long after the last keystroke before searching, so typing doesn't flood the server. */
const SEARCH_DEBOUNCE_MS = 300

const searchText = ref<string | null>(query.value.q)

/** What the search field asks for; clearing it gives null. */
function searchedFor(typed: string | null): string {
  return (typed ?? '').trim()
}
let searchTimer: ReturnType<typeof setTimeout> | undefined

watch(searchText, (typed) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    const q = searchedFor(typed)
    if (q !== query.value.q) void setQuery({ q })
  }, SEARCH_DEBOUNCE_MS)
})

// Back and forward change the URL: show its search in the field.
watch(
  () => query.value.q,
  (q) => {
    if (q !== searchedFor(searchText.value)) searchText.value = q
  },
)

onBeforeUnmount(() => clearTimeout(searchTimer))

type Pagination = NonNullable<QTableProps['pagination']>

/** The Task List's sort and page, as the URL says. The server does the sorting and paging. */
const pagination = computed<Pagination>(() => ({
  sortBy: query.value.sort,
  descending: query.value.order === 'desc',
  page: Math.floor(query.value.offset / query.value.limit) + 1,
  rowsPerPage: query.value.limit,
  rowsNumber: page.value?.total ?? 0,
}))

/**
 * Quasar treats `pagination` as controlled only when this listener exists;
 * without it the table keeps a stale copy of its own. The URL is the source
 * of truth, so a change comes back through `onRequest` and the route.
 */
function keepPaginationControlled() {}

/** A header click or page change: write it to the URL. */
function onRequest({ pagination: next }: { pagination: Pagination }) {
  const limit = next.rowsPerPage ?? query.value.limit
  const sort = (next.sortBy ?? query.value.sort) as TaskSort
  const order = next.descending ? 'desc' : 'asc'
  const sortChanged = sort !== query.value.sort || order !== query.value.order
  // A new sort or page size starts again from the first page.
  const offset = sortChanged || limit !== query.value.limit ? 0 : ((next.page ?? 1) - 1) * limit
  void setQuery({ sort, order, limit, offset })
}

const totalLabel = computed(() => {
  const total = page.value?.total ?? 0
  return total === 1 ? '1 Task' : `${total} Tasks`
})

// Column names come from the Board, which this page may be the first to need.
onMounted(() => {
  if (boardStore.board === null) void boardStore.fetchBoard()
})
</script>

<style scoped lang="scss">
.task-list__row {
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--q-primary);
    outline-offset: -2px;
  }
}
</style>
