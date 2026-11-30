/**
 * An in-memory fake of the Kanbi API, built on MSW and typed from the
 * generated OpenAPI types. Tests talk to it only over HTTP: they seed its
 * state, make it fail on demand, and read back what it holds.
 *
 * Each endpoint is one `route()` call in `routes`. Later tickets add their
 * endpoints there, following the API's rules from openapi.json.
 */
import { http, HttpResponse, type HttpResponseResolver } from 'msw'
import type { components } from '@/api/schema'
import { FAKE_API_BASE_URL, FAKE_API_KEY } from './constants'

type Schemas = components['schemas']
export type BoardRead = Schemas['BoardRead']
export type ColumnSummary = Schemas['ColumnSummary']
export type TaskRead = Schemas['TaskRead']
export type ErrorResponse = Schemas['ErrorResponse']
export type FieldError = Schemas['FieldError']
export type ColumnRename = Schemas['ColumnRename']

/** What the fake holds: one Board (or none), its Columns and every Task. */
export interface FakeKanbiState {
  board: { id: number; name: string } | null
  columns: ColumnSummary[]
  tasks: TaskRead[]
}

/** A failure the fake answers with instead of running the endpoint. */
export type FakeFailure =
  | { kind: 'unauthorized'; detail?: string }
  | { kind: 'not-found'; detail?: string }
  | { kind: 'validation'; detail?: string; errors?: FieldError[] }
  | { kind: 'server'; status?: number; detail?: string }
  | { kind: 'network' }

/** Which requests a failure applies to. Omitted fields match anything. */
export interface FailureMatch {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  /** An API path as written in openapi.json, such as `/api/v1/board`. */
  path?: string
}

/** A Task to seed. Anything left out gets a sensible value. */
export interface TaskSeed {
  id?: number
  title: string
  description?: string | null
  created_at?: string
  modified_at?: string
}

/** A Column to seed, with its Tasks in Position order (top first). */
export interface ColumnSeed {
  id?: number
  name: string
  /** Defaults to the Column's index in the seed. */
  order_index?: number
  tasks?: TaskSeed[]
}

export interface BoardSeed {
  id?: number
  name?: string
  columns?: ColumnSeed[]
}

const SEED_TIMESTAMP = '2026-01-05T09:30:00Z'
const DEFAULT_BOARD_NAME = 'My Board'
const UNAUTHORIZED_DETAIL = 'Invalid or missing API key'

/** The Board every test starts with unless it seeds its own. */
export const DEFAULT_BOARD_SEED: BoardSeed = {
  name: DEFAULT_BOARD_NAME,
  columns: [{ name: 'To do' }, { name: 'In progress' }, { name: 'Done' }],
}

interface ArmedFailure {
  failure: FakeFailure
  match: FailureMatch
  /** Kept after it fires, until `heal()`. */
  untilHealed: boolean
}

const API_PREFIX = '/api/v1'

export class FakeKanbi {
  state: FakeKanbiState = { board: null, columns: [], tasks: [] }
  /** The key the fake accepts. Change it to make every request a 401. */
  acceptedApiKey = FAKE_API_KEY

  private failures: ArmedFailure[] = []
  private nextId = 1

  constructor() {
    this.reset()
  }

  /** Puts the fake back to the default Board, the right key and no failures. */
  reset(): void {
    this.heal()
    this.acceptedApiKey = FAKE_API_KEY
    this.seed(DEFAULT_BOARD_SEED)
  }

  /** Replaces everything the fake holds with the given Board. */
  seed(seed: BoardSeed): void {
    this.nextId = 1
    const boardId = seed.id ?? this.takeId()
    const columns: ColumnSummary[] = []
    const tasks: TaskRead[] = []

    ;(seed.columns ?? []).forEach((columnSeed, columnIndex) => {
      const column: ColumnSummary = {
        id: columnSeed.id ?? this.takeId(),
        name: columnSeed.name,
        order_index: columnSeed.order_index ?? columnIndex,
      }
      columns.push(column)
      ;(columnSeed.tasks ?? []).forEach((taskSeed, position) => {
        tasks.push({
          id: taskSeed.id ?? this.takeId(),
          column_id: column.id,
          position,
          title: taskSeed.title,
          description: taskSeed.description ?? null,
          created_at: taskSeed.created_at ?? SEED_TIMESTAMP,
          modified_at: taskSeed.modified_at ?? taskSeed.created_at ?? SEED_TIMESTAMP,
        })
      })
    })

    const usedIds = [boardId, ...columns.map((c) => c.id), ...tasks.map((t) => t.id)]
    this.nextId = Math.max(0, ...usedIds) + 1
    this.state = {
      board: { id: boardId, name: seed.name ?? DEFAULT_BOARD_NAME },
      columns,
      tasks,
    }
  }

  /** Takes the Board away, as on a server that has none yet. */
  removeBoard(): void {
    this.seed({})
    this.state.board = null
  }

  /** Answers the next matching request with `failure`. */
  failNext(failure: FakeFailure, match: FailureMatch = {}): void {
    this.failures.push({ failure, match, untilHealed: false })
  }

  /** Answers every matching request with `failure` until `heal()` is called. */
  failUntilHealed(failure: FakeFailure, match: FailureMatch = {}): void {
    this.failures.push({ failure, match, untilHealed: true })
  }

  /** Disarms every failure, so requests succeed again. */
  heal(): void {
    this.failures = []
  }

  /** The Board as `GET /board` would return it right now. */
  currentBoard(): BoardRead | null {
    const { board } = this.state
    if (board === null) return null
    return {
      ...board,
      columns: [...this.state.columns]
        .sort((a, b) => a.order_index - b.order_index)
        .map((column) => ({
          ...column,
          tasks: this.state.tasks
            .filter((task) => task.column_id === column.id)
            .sort((a, b) => a.position - b.position)
            .map((task) => ({ ...task })),
        })),
    }
  }

  /** The MSW handlers for every endpoint the fake implements. */
  get handlers() {
    return [
      this.route('get', '/board', () => {
        const board = this.currentBoard()
        if (board === null) {
          return HttpResponse.json<ErrorResponse>(
            { detail: 'Board not found', errors: [] },
            { status: 404 },
          )
        }
        return HttpResponse.json<BoardRead>(board)
      }),

      this.route('patch', '/columns/{column_id}', async ({ params, request }) => {
        const column = this.state.columns.find((c) => c.id === Number(params.column_id))
        if (column === undefined) return errorResponse(404, 'Column not found')

        const body: unknown = await request.json()
        const errors = checkColumnRename(body)
        if (errors.length > 0) return errorResponse(422, 'Validation failed', errors)

        column.name = (body as ColumnRename).name
        return HttpResponse.json<ColumnSummary>({ ...column })
      }),
    ]
  }

  private takeId(): number {
    return this.nextId++
  }

  /**
   * Registers one endpoint, at its path as written in openapi.json (such as
   * `/columns/{column_id}`). Every route checks `X-API-Key` and then any
   * armed failure before it runs the endpoint's own rules.
   */
  private route(
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    resolver: HttpResponseResolver,
  ) {
    const apiPath = `${API_PREFIX}${path}`
    const upperMethod = method.toUpperCase() as NonNullable<FailureMatch['method']>
    const mswPath = apiPath.replace(/\{(\w+)\}/g, ':$1')
    return http[method](`${FAKE_API_BASE_URL}${mswPath}`, (info) => {
      if (info.request.headers.get('X-API-Key') !== this.acceptedApiKey) {
        return errorResponse(401, UNAUTHORIZED_DETAIL)
      }

      const armed = this.failures.find(
        ({ match }) =>
          (match.method === undefined || match.method === upperMethod) &&
          (match.path === undefined || match.path === apiPath),
      )
      if (armed !== undefined) {
        if (!armed.untilHealed) this.failures.splice(this.failures.indexOf(armed), 1)
        return failureResponse(armed.failure)
      }

      return resolver(info)
    })
  }
}

/** `ColumnRename.name`'s `maxLength` in openapi.json, counted in code points as Pydantic does. */
const MAX_COLUMN_NAME_LENGTH = 50

/** The API's rules for `ColumnRename`: only `name`, 1 to 50 characters. */
function checkColumnRename(body: unknown): FieldError[] {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return [{ loc: ['body'], msg: 'Input should be an object', type: 'model_type' }]
  }
  const errors: FieldError[] = Object.keys(body)
    .filter((field) => field !== 'name')
    .map((field) => ({
      loc: ['body', field],
      msg: 'Extra inputs are not permitted',
      type: 'extra_forbidden',
    }))
  const { name } = body as Record<string, unknown>
  if (typeof name !== 'string') {
    errors.push({ loc: ['body', 'name'], msg: 'Field required', type: 'missing' })
  } else if ([...name].length < 1) {
    errors.push({
      loc: ['body', 'name'],
      msg: 'String should have at least 1 character',
      type: 'string_too_short',
    })
  } else if ([...name].length > MAX_COLUMN_NAME_LENGTH) {
    errors.push({
      loc: ['body', 'name'],
      msg: 'String should have at most 50 characters',
      type: 'string_too_long',
    })
  }
  return errors
}

function errorResponse(status: number, detail: string, errors: FieldError[] = []) {
  return HttpResponse.json<ErrorResponse>({ detail, errors }, { status })
}

function failureResponse(failure: FakeFailure) {
  switch (failure.kind) {
    case 'network':
      return HttpResponse.error()
    case 'unauthorized':
      return errorResponse(401, failure.detail ?? UNAUTHORIZED_DETAIL)
    case 'not-found':
      return errorResponse(404, failure.detail ?? 'Not found')
    case 'validation':
      return errorResponse(422, failure.detail ?? 'Validation failed', failure.errors ?? [])
    case 'server':
      return errorResponse(failure.status ?? 500, failure.detail ?? 'Internal server error')
  }
}
