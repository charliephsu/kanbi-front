import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/**
 * The Task open in the Task dialog, kept in the URL as `?task=<id>` so a
 * refresh or a shared link opens it again.
 */
export function useOpenTask() {
  const route = useRoute()
  const router = useRouter()

  /** The id in `?task=`, or null when no Task is open. Not checked against the server. */
  const openTaskId = computed<number | null>(() => {
    const value = route.query.task
    if (typeof value !== 'string' || !/^\d+$/.test(value)) return null
    return Number(value)
  })

  /** Whether `?task=` is present at all, even with something that isn't an id. */
  const hasTaskParameter = computed(() => route.query.task !== undefined)

  async function openTask(taskId: number): Promise<void> {
    await router.replace({ query: { ...route.query, task: String(taskId) } })
  }

  async function closeTask(): Promise<void> {
    const query = { ...route.query }
    delete query.task
    await router.replace({ query })
  }

  return { openTaskId, hasTaskParameter, openTask, closeTask }
}
