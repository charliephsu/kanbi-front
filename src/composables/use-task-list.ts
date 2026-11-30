import { computed, ref, watch, type Ref } from 'vue'
import { kanbiClient, unwrap, type Schemas } from '@/api/client'
import type { paths } from '@/api/schema'
import { reportFailure } from '@/notify'
import { useSettingsStore } from '@/stores/settings-store'
import { endOfDayUtc, startOfDayUtc } from '@/time'
import type { TaskListQuery } from './use-task-list-query'

/** One page of the Task List, as `GET /tasks` returns it. */
type TaskListResult = Schemas['TaskListPage']
/** `GET /tasks`'s query parameters. */
type TaskListParams = NonNullable<paths['/api/v1/tasks']['get']['parameters']['query']>

/**
 * Fetches the page of the Task List that `query` describes, again whenever
 * it or the Timezone changes. A date range covers whole days in the
 * Timezone, so a query with one waits until the Timezone has loaded.
 */
export function useTaskList(query: Ref<TaskListQuery>) {
  const settingsStore = useSettingsStore()
  const page = ref<TaskListResult | null>(null)
  const loading = ref(false)
  /** Whether the last load failed (its reason is shown as a toast). */
  const loadFailed = ref(false)

  /** The request's query parameters, or null while waiting for the Timezone. */
  const params = computed(() => taskListParams(query.value, settingsStore.timezone))

  // Only the newest request may write its result.
  let latestRequest = 0

  async function refresh(): Promise<void> {
    const requestId = ++latestRequest
    loading.value = true
    const requestParams = params.value
    if (requestParams === null) {
      // Without the Timezone a day has no bounds. Its arrival refreshes;
      // if it can't be loaded, say so (Retry tries the Timezone again).
      await settingsStore.ensureSettings()
      if (requestId === latestRequest && settingsStore.timezone === null) {
        loadFailed.value = true
        loading.value = false
      }
      return
    }
    try {
      const fetched = await unwrap(
        kanbiClient.GET('/api/v1/tasks', { params: { query: requestParams } }),
      )
      if (requestId === latestRequest) {
        page.value = fetched
        loadFailed.value = false
      }
    } catch (cause) {
      if (requestId === latestRequest) loadFailed.value = true
      // A 404 or 422 is toasted here; a rejected key, an unreachable server
      // and server errors are handled app-wide (App.vue).
      reportFailure(cause)
    } finally {
      if (requestId === latestRequest) loading.value = false
    }
  }

  // Fetch again only when the request itself would differ: the Timezone
  // arriving or changing matters only to a date range.
  watch(
    () => JSON.stringify(params.value),
    () => void refresh(),
    { immediate: true },
  )

  return { page, loading, loadFailed, refresh }
}

/**
 * `GET /tasks`'s query parameters for a view. A date range's `from` is
 * 00:00:00.000 on its day and `to` is 23:59:59.999 on its day, in the
 * Timezone, sent in UTC. Null when a range is set but the Timezone hasn't
 * loaded.
 */
function taskListParams(view: TaskListQuery, timezone: string | null): TaskListParams | null {
  const days = {
    created_from: view.createdFrom,
    created_to: view.createdTo,
    modified_from: view.modifiedFrom,
    modified_to: view.modifiedTo,
  }
  const bounds: Partial<Record<keyof typeof days, string>> = {}
  for (const [key, day] of Object.entries(days) as [keyof typeof days, string | null][]) {
    if (day === null) continue
    if (timezone === null) return null
    bounds[key] = key.endsWith('_from') ? startOfDayUtc(day, timezone) : endOfDayUtc(day, timezone)
  }
  return {
    ...(view.q === '' ? {} : { q: view.q }),
    ...(view.columnId === null ? {} : { column_id: [view.columnId] }),
    sort: view.sort,
    order: view.order,
    offset: view.offset,
    limit: view.limit,
    ...bounds,
  }
}
