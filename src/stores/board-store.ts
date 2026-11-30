import { defineStore } from 'pinia'
import { ref } from 'vue'
import { kanbiClient, unwrap, type Schemas } from '@/api/client'
import { ApiError } from '@/api/errors'

export type Task = Schemas['TaskRead']
export type Column = Schemas['ColumnRead']
export type Board = Schemas['BoardRead']
/** What the user enters for a new Task. */
export interface NewTask {
  title: string
  description: string | null
}

/** Holds the Board, with its Columns in order and each Column's Tasks in Position order. */
export const useBoardStore = defineStore('board', () => {
  const board = ref<Board | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)

  // Only the newest fetch may write its result, so a slow, older response
  // never overwrites a newer one.
  let latestFetch = 0

  async function fetchBoard(): Promise<void> {
    const fetchId = ++latestFetch
    loading.value = true
    try {
      const fetched = await unwrap(kanbiClient.GET('/api/v1/board'))
      if (fetchId !== latestFetch) return
      board.value = inBoardOrder(fetched)
      error.value = null
    } catch (cause) {
      if (fetchId !== latestFetch) return
      error.value =
        cause instanceof ApiError ? cause : new ApiError('server', 'Something went wrong')
      // The server says it has no Board, so don't keep showing an old one.
      if (error.value.kind === 'not-found') board.value = null
    } finally {
      if (fetchId === latestFetch) loading.value = false
    }
  }

  function findColumn(columnId: number): Column | undefined {
    return board.value?.columns.find((column) => column.id === columnId)
  }

  /**
   * Renames a Column at once, then takes the server's name as final. If the
   * server refuses, the old name comes back and the error is rethrown.
   */
  async function renameColumn(columnId: number, name: string): Promise<void> {
    const column = findColumn(columnId)
    if (column === undefined) return
    const previousName = column.name
    column.name = name

    try {
      const renamed = await unwrap(
        kanbiClient.PATCH('/api/v1/columns/{column_id}', {
          params: { path: { column_id: columnId } },
          body: { name },
        }),
      )
      setColumnName(columnId, renamed.name)
    } catch (cause) {
      setColumnName(columnId, previousName)
      throw cause
    }
  }

  function setColumnName(columnId: number, name: string): void {
    // Look the Column up again: a refetch may have replaced the Board meanwhile.
    const column = findColumn(columnId)
    if (column !== undefined) column.name = name
  }

  // Placeholder Tasks get negative ids, which the server never uses.
  let lastPlaceholderId = 0

  /**
   * Adds a placeholder Task at the bottom of a Column at once, then swaps in
   * the server's Task. If the server refuses, the placeholder goes and the
   * error is rethrown.
   */
  async function createTask(columnId: number, fields: NewTask): Promise<void> {
    const column = findColumn(columnId)
    if (column === undefined) return
    const now = new Date().toISOString()
    const placeholder: Task = {
      id: --lastPlaceholderId,
      column_id: columnId,
      position: column.tasks.length,
      title: fields.title,
      description: fields.description,
      created_at: now,
      modified_at: now,
    }
    column.tasks.push(placeholder)

    try {
      const created = await unwrap(
        kanbiClient.POST('/api/v1/tasks', { body: { ...fields, column_id: columnId } }),
      )
      replaceTask(columnId, placeholder.id, created)
    } catch (cause) {
      removeTask(columnId, placeholder.id)
      throw cause
    }
  }

  /** Puts `task` where the Task with `taskId` is in this Column. */
  function replaceTask(columnId: number, taskId: number, task: Task): void {
    spliceTask(columnId, taskId, task)
  }

  /** Takes the Task with `taskId` out of this Column. */
  function removeTask(columnId: number, taskId: number): void {
    spliceTask(columnId, taskId)
  }

  function spliceTask(columnId: number, taskId: number, ...replacement: Task[]): void {
    // Look the Column up again: a refetch may have replaced the Board meanwhile.
    const tasks = findColumn(columnId)?.tasks
    const index = tasks?.findIndex((t) => t.id === taskId) ?? -1
    if (tasks !== undefined && index !== -1) tasks.splice(index, 1, ...replacement)
  }

  return { board, loading, error, fetchBoard, renameColumn, createTask }
})

function inBoardOrder(board: Board): Board {
  return {
    ...board,
    columns: [...board.columns]
      .sort((a, b) => a.order_index - b.order_index)
      .map((column) => ({
        ...column,
        tasks: [...column.tasks].sort((a, b) => a.position - b.position),
      })),
  }
}
