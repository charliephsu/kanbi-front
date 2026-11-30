import { defineStore } from 'pinia'
import { ref } from 'vue'
import { kanbiClient, unwrap, type Schemas } from '@/api/client'
import { ApiError } from '@/api/errors'

export type Task = Schemas['TaskRead']
export type Column = Schemas['ColumnRead']
export type Board = Schemas['BoardRead']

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

  return { board, loading, error, fetchBoard }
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
