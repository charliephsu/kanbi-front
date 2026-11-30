import { ref, watch, type Ref } from 'vue'
import { kanbiClient, unwrap, type Schemas } from '@/api/client'
import { reportFailure } from '@/notify'
import type { TaskListQuery } from './use-task-list-query'

/** One page of the Task List, as `GET /tasks` returns it. */
type TaskListResult = Schemas['TaskListPage']

/** Fetches the page of the Task List that `query` describes, again whenever it changes. */
export function useTaskList(query: Ref<TaskListQuery>) {
  const page = ref<TaskListResult | null>(null)
  const loading = ref(false)
  /** Whether the last load failed (its reason is shown as a toast). */
  const loadFailed = ref(false)

  // Only the newest request may write its result.
  let latestRequest = 0

  async function refresh(): Promise<void> {
    const requestId = ++latestRequest
    const view = query.value
    loading.value = true
    try {
      const fetched = await unwrap(
        kanbiClient.GET('/api/v1/tasks', {
          params: {
            query: {
              ...(view.q === '' ? {} : { q: view.q }),
              ...(view.columnId === null ? {} : { column_id: [view.columnId] }),
              sort: view.sort,
              order: view.order,
              offset: view.offset,
              limit: view.limit,
            },
          },
        }),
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

  watch(query, () => void refresh(), { immediate: true, deep: true })

  return { page, loading, loadFailed, refresh }
}
