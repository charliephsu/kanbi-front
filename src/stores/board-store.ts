import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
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

/** Changes to a Task's fields. Only the fields present are sent; `null` clears the description. */
export interface TaskChanges {
  title?: string
  description?: string | null
}

/** Whether this is a Task still being created, not yet saved by the server. */
export function isPlaceholder(task: Task): boolean {
  // Placeholder Tasks get negative ids, which the server never uses.
  return task.id < 0
}

/** Holds the Board, with its Columns in order and each Column's Tasks in Position order. */
export const useBoardStore = defineStore('board', () => {
  const board = ref<Board | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)
  /** The Board's Columns in order, or none until the Board has loaded. */
  const columns = computed(() => board.value?.columns ?? [])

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

  // Counts down from -1: see isPlaceholder().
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

  /** The Task with this id wherever it is on the Board, if the Board holds it. */
  function findTask(taskId: number): Task | undefined {
    for (const column of board.value?.columns ?? []) {
      const task = column.tasks.find((t) => t.id === taskId)
      if (task !== undefined) return task
    }
    return undefined
  }

  /**
   * Edits a Task, showing the change on the Board at once, and returns the
   * server's Task. If the server refuses, the Board goes back to how it was
   * and the error is rethrown. Works for Tasks not on the Board too.
   */
  async function editTask(taskId: number, changes: TaskChanges): Promise<Task> {
    const onBoard = findTask(taskId)
    const before = onBoard === undefined ? undefined : { ...onBoard }
    if (onBoard !== undefined) Object.assign(onBoard, changes)

    try {
      const edited = await unwrap(
        kanbiClient.PATCH('/api/v1/tasks/{task_id}', {
          params: { path: { task_id: taskId } },
          body: changes,
        }),
      )
      replaceTask(edited.column_id, taskId, edited)
      return edited
    } catch (cause) {
      if (before !== undefined) replaceTask(before.column_id, taskId, before)
      throw cause
    }
  }

  /**
   * Deletes a Task, taking it off the Board at once and moving the Tasks
   * below it up. If the server refuses, it goes back where it was and the
   * error is rethrown; if the server says it was already gone, it stays off.
   */
  async function deleteTask(taskId: number): Promise<void> {
    const onBoard = findTask(taskId)
    const position = onBoard === undefined ? -1 : tasksIn(onBoard.column_id).indexOf(onBoard)
    if (onBoard !== undefined) {
      removeTask(onBoard.column_id, taskId)
      renumber(onBoard.column_id)
    }

    try {
      await unwrap(
        kanbiClient.DELETE('/api/v1/tasks/{task_id}', { params: { path: { task_id: taskId } } }),
      )
    } catch (cause) {
      const alreadyGone = cause instanceof ApiError && cause.kind === 'not-found'
      if (onBoard !== undefined && !alreadyGone) {
        tasksIn(onBoard.column_id).splice(position, 0, onBoard)
        renumber(onBoard.column_id)
      }
      throw cause
    }
  }

  /**
   * Moves a Task to a Position in a Column (the same one or another), or to
   * the bottom when no Position is given. The Board shows the Move at once,
   * then takes the server's Position for the Task and re-numbers both
   * Columns the way the API does. If the server refuses, the Task goes back
   * to its old Column and Position (leaving any other change made meanwhile
   * alone) and the error is rethrown.
   */
  async function moveTask(taskId: number, toColumnId: number, position?: number): Promise<void> {
    const task = findTask(taskId)
    if (task === undefined) return
    const from = { columnId: task.column_id, position: tasksIn(task.column_id).indexOf(task) }
    placeTask(task, toColumnId, position)

    try {
      const moved = await unwrap(
        kanbiClient.POST('/api/v1/tasks/{task_id}/move', {
          params: { path: { task_id: taskId } },
          body:
            position === undefined
              ? { column_id: toColumnId }
              : { column_id: toColumnId, position },
        }),
      )
      placeTask(moved, moved.column_id, moved.position)
    } catch (cause) {
      const current = findTask(taskId)
      if (current !== undefined) placeTask(current, from.columnId, from.position)
      throw cause
    }
  }

  /**
   * Takes `task` out of wherever it is on the Board and puts it at `position`
   * (or the bottom) in a Column, re-numbering every Column it touched.
   */
  function placeTask(task: Task, columnId: number, position?: number): void {
    for (const column of board.value?.columns ?? []) {
      const index = column.tasks.findIndex((t) => t.id === task.id)
      if (index === -1) continue
      column.tasks.splice(index, 1)
      renumber(column.id)
    }
    const tasks = tasksIn(columnId)
    const clampedPosition = Math.min(position ?? tasks.length, tasks.length)
    tasks.splice(clampedPosition, 0, { ...task, column_id: columnId })
    renumber(columnId)
  }

  function tasksIn(columnId: number): Task[] {
    return findColumn(columnId)?.tasks ?? []
  }

  /** Numbers a Column's Positions from zero, top to bottom, as the API does. */
  function renumber(columnId: number): void {
    tasksIn(columnId).forEach((task, position) => {
      task.position = position
    })
  }

  /** Gets one Task from the server, whether or not it is on the Board. */
  function fetchTask(taskId: number): Promise<Task> {
    return unwrap(
      kanbiClient.GET('/api/v1/tasks/{task_id}', { params: { path: { task_id: taskId } } }),
    )
  }

  return {
    board,
    columns,
    loading,
    error,
    fetchBoard,
    renameColumn,
    createTask,
    fetchTask,
    editTask,
    deleteTask,
    moveTask,
  }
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
