import { computed } from 'vue'
import { useRoute, useRouter, type LocationQuery, type LocationQueryRaw } from 'vue-router'
import type { Schemas } from '@/api/client'
import { isCalendarDay } from '@/time'

export type TaskSort = Schemas['TaskSort']
type SortOrder = Schemas['SortOrder']

/** What the Task List shows. The URL query is the source of truth. */
export interface TaskListQuery {
  /** Search text, or '' for none. */
  q: string
  /** The one Column to show, or null for every Column. */
  columnId: number | null
  sort: TaskSort
  order: SortOrder
  offset: number
  limit: number
  /**
   * The created and modified date ranges: calendar days (`yyyy-MM-dd`) in
   * the Timezone, each end inclusive, or null for an open end.
   */
  createdFrom: string | null
  createdTo: string | null
  modifiedFrom: string | null
  modifiedTo: string | null
}

/** The Task List's date range ends, each a calendar day in the Timezone or null. */
export type DateBoundKey = 'createdFrom' | 'createdTo' | 'modifiedFrom' | 'modifiedTo'

const DEFAULT_TASK_LIST_QUERY: TaskListQuery = {
  q: '',
  columnId: null,
  sort: 'modified_at',
  order: 'desc',
  offset: 0,
  limit: 25,
  createdFrom: null,
  createdTo: null,
  modifiedFrom: null,
  modifiedTo: null,
}

export const PAGE_SIZES = [10, 25, 50, 100] as const

const SORTS: readonly TaskSort[] = ['created_at', 'modified_at', 'column', 'title']

/**
 * The Task List's view, read from and written to the URL query, so a
 * refresh, the back button or a shared link restores it. The keys match the
 * API's (`q`, `column_id`, `sort`, `order`, `offset`, `limit`,
 * `created_from`, `created_to`, `modified_from`, `modified_to`). A date
 * bound stays a calendar day in the URL; only the request turns it into a
 * UTC instant. Values left at their defaults stay out of the URL. Other
 * parameters (such as `task`) are kept.
 */
export function useTaskListQuery() {
  const route = useRoute()
  const router = useRouter()

  const query = computed<TaskListQuery>(() => readQuery(route.query))

  /**
   * Changes the view, adding a history entry so Back returns to the last one.
   * Any change other than the page itself (a search, filter, sort or page
   * size) starts again from the first page.
   */
  async function setQuery(changes: Partial<TaskListQuery>): Promise<void> {
    const next = { ...query.value, ...changes }
    const onlyPageChanged = (Object.keys(changes) as (keyof TaskListQuery)[]).every(
      (key) => key === 'offset' || changes[key] === query.value[key],
    )
    if (!onlyPageChanged) next.offset = 0
    await router.push({ query: writeQuery(route.query, next) })
  }

  return { query, setQuery }
}

function readQuery(raw: LocationQuery): TaskListQuery {
  const text = (key: string) => (typeof raw[key] === 'string' ? raw[key] : undefined)
  const wholeNumber = (key: string) => {
    const value = text(key)
    return value !== undefined && /^\d+$/.test(value) ? Number(value) : undefined
  }
  const day = (key: string) => {
    const value = text(key)
    return value !== undefined && isCalendarDay(value) ? value : null
  }
  const sort = text('sort')
  const order = text('order')
  const limit = wholeNumber('limit')
  const defaults = DEFAULT_TASK_LIST_QUERY
  return {
    q: text('q') ?? defaults.q,
    columnId: wholeNumber('column_id') ?? defaults.columnId,
    sort: SORTS.find((known) => known === sort) ?? defaults.sort,
    order: order === 'asc' || order === 'desc' ? order : defaults.order,
    offset: wholeNumber('offset') ?? defaults.offset,
    limit:
      limit !== undefined && (PAGE_SIZES as readonly number[]).includes(limit)
        ? limit
        : defaults.limit,
    createdFrom: day('created_from'),
    createdTo: day('created_to'),
    modifiedFrom: day('modified_from'),
    modifiedTo: day('modified_to'),
  }
}

function writeQuery(current: LocationQuery, view: TaskListQuery): LocationQueryRaw {
  const next: LocationQueryRaw = { ...current }
  const defaults = DEFAULT_TASK_LIST_QUERY
  const set = (key: string, value: string | number | null, fallback: string | number | null) => {
    if (value === fallback || value === null || value === '') delete next[key]
    else next[key] = String(value)
  }
  set('q', view.q, defaults.q)
  set('column_id', view.columnId, defaults.columnId)
  set('sort', view.sort, defaults.sort)
  set('order', view.order, defaults.order)
  set('offset', view.offset, defaults.offset)
  set('limit', view.limit, defaults.limit)
  set('created_from', view.createdFrom, defaults.createdFrom)
  set('created_to', view.createdTo, defaults.createdTo)
  set('modified_from', view.modifiedFrom, defaults.modifiedFrom)
  set('modified_to', view.modifiedTo, defaults.modifiedTo)
  return next
}
