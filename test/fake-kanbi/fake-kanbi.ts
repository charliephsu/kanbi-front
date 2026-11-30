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
export type TaskCreate = Schemas['TaskCreate']
export type TaskEdit = Schemas['TaskEdit']
export type TaskMove = Schemas['TaskMove']
export type SettingsRead = Schemas['SettingsRead']
/** One page of the Task List, as `GET /tasks` returns it. */
export type TaskListResult = Schemas['TaskListPage']
export type SettingsUpdate = Schemas['SettingsUpdate']
export type HTTPValidationError = Schemas['HTTPValidationError']

/** What the fake holds: one Board (or none), its Columns, every Task and the Timezone. */
export interface FakeKanbiState {
  board: { id: number; name: string } | null
  columns: ColumnSummary[]
  tasks: TaskRead[]
  /** An IANA zone name. The API's default is UTC. */
  timezone: string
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
  state: FakeKanbiState = { board: null, columns: [], tasks: [], timezone: 'UTC' }
  /** The key the fake accepts. Change it to make every request a 401. */
  acceptedApiKey = FAKE_API_KEY
  /** The query of every `GET /tasks` received since the last reset, oldest first. */
  taskListQueries: URLSearchParams[] = []

  private failures: ArmedFailure[] = []
  private nextId = 1

  constructor() {
    this.reset()
  }

  /** Puts the fake back to the default Board, the right key and no failures. */
  reset(): void {
    this.heal()
    this.acceptedApiKey = FAKE_API_KEY
    this.taskListQueries = []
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
      timezone: 'UTC',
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

  /** The Tasks the fake holds in this Column, top to bottom. */
  tasksIn(columnId: number): TaskRead[] {
    return this.state.tasks
      .filter((task) => task.column_id === columnId)
      .sort((a, b) => a.position - b.position)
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
        const errors = checkBody(body, COLUMN_RENAME_RULES)
        if (errors.length > 0) return errorResponse(422, 'Validation failed', errors)

        column.name = (body as ColumnRename).name
        return HttpResponse.json<ColumnSummary>({ ...column })
      }),

      this.route('post', '/tasks', async ({ request }) => {
        const body: unknown = await request.json()
        const errors = checkBody(body, TASK_CREATE_RULES)
        if (errors.length > 0) return errorResponse(422, 'Validation failed', errors)

        const { title, description, column_id } = body as TaskCreate
        const column =
          column_id === undefined || column_id === null
            ? this.firstColumn()
            : this.state.columns.find((c) => c.id === column_id)
        if (column === undefined) return columnNotFound()

        const now = new Date().toISOString()
        const task: TaskRead = {
          id: this.takeId(),
          column_id: column.id,
          position: this.state.tasks.filter((t) => t.column_id === column.id).length,
          title,
          description: description ?? null,
          created_at: now,
          modified_at: now,
        }
        this.state.tasks.push(task)
        return HttpResponse.json<TaskRead>({ ...task }, { status: 201 })
      }),

      this.route('get', '/tasks', ({ request }) => {
        const params = new URL(request.url).searchParams
        this.taskListQueries.push(params)
        const query = readTaskListQuery(params)
        if ('errors' in query) return errorResponse(422, 'Validation failed', query.errors)

        const columnOrder = new Map(this.state.columns.map((c) => [c.id, c.order_index]))
        const needle = query.q?.toLowerCase()
        const matches = this.state.tasks
          .filter(
            (task) => query.columnIds.length === 0 || query.columnIds.includes(task.column_id),
          )
          .filter(
            (task) =>
              needle === undefined ||
              task.title.toLowerCase().includes(needle) ||
              (task.description ?? '').toLowerCase().includes(needle),
          )
          .filter((task) => within(task.created_at, query.createdFrom, query.createdTo))
          .filter((task) => within(task.modified_at, query.modifiedFrom, query.modifiedTo))
          .sort((a, b) => compareTasks(a, b, query.sort, query.order, columnOrder))

        return HttpResponse.json<TaskListResult>({
          items: matches.slice(query.offset, query.offset + query.limit).map((t) => ({ ...t })),
          total: matches.length,
          offset: query.offset,
          limit: query.limit,
        })
      }),

      this.route('get', '/tasks/{task_id}', ({ params }) => {
        const task = this.taskFromPath(params.task_id)
        if (task instanceof Response) return task
        return HttpResponse.json<TaskRead>({ ...task })
      }),

      this.route('patch', '/tasks/{task_id}', async ({ params, request }) => {
        const task = this.taskFromPath(params.task_id)
        if (task instanceof Response) return task

        const body: unknown = await request.json()
        const errors = checkBody(body, TASK_EDIT_RULES)
        const edit = body as TaskEdit
        if (errors.length === 0 && edit.title === undefined && edit.description === undefined) {
          errors.push({
            loc: ['body'],
            msg: 'Send at least one field to change',
            type: 'value_error',
          })
        }
        if (errors.length > 0) return errorResponse(422, 'Validation failed', errors)

        if (edit.title !== undefined && edit.title !== null) task.title = edit.title
        if (edit.description !== undefined) task.description = edit.description
        task.modified_at = new Date().toISOString()
        return HttpResponse.json<TaskRead>({ ...task })
      }),

      this.route('post', '/tasks/{task_id}/move', async ({ params, request }) => {
        const task = this.taskFromPath(params.task_id)
        if (task instanceof Response) return task

        const body: unknown = await request.json()
        const errors = checkBody(body, TASK_MOVE_RULES)
        if (errors.length > 0) return errorResponse(422, 'Validation failed', errors)
        const { column_id, position } = body as TaskMove
        if (!this.state.columns.some((column) => column.id === column_id)) return columnNotFound()

        // Take the Task out, then put it in at the Position, or the bottom.
        const fromColumnId = task.column_id
        const target = this.tasksIn(column_id).filter((t) => t.id !== task.id)
        const requested = position === undefined || position === null ? target.length : position
        target.splice(Math.min(requested, target.length), 0, task)
        task.column_id = column_id
        target.forEach((t, newPosition) => {
          t.position = newPosition
        })
        if (fromColumnId !== column_id) this.renumber(fromColumnId)
        task.modified_at = new Date().toISOString()
        return HttpResponse.json<TaskRead>({ ...task })
      }),

      this.route('get', '/settings', () =>
        HttpResponse.json<SettingsRead>({ timezone: this.state.timezone }),
      ),

      this.route('patch', '/settings', async ({ request }) => {
        const body: unknown = await request.json()
        const errors = checkBody(body, SETTINGS_UPDATE_RULES)
        const { timezone } = body as SettingsUpdate
        // Assumed: openapi.json doesn't say the API checks the zone, but it
        // surely refuses one it can't use. UTC is valid though some runtimes
        // leave it out of Intl's list.
        const knownZone =
          timezone === 'UTC' || Intl.supportedValuesOf('timeZone').includes(timezone)
        if (errors.length === 0 && !knownZone) {
          errors.push({ loc: ['body', 'timezone'], msg: 'Unknown time zone', type: 'value_error' })
        }
        if (errors.length > 0) return errorResponse(422, 'Validation failed', errors)

        this.state.timezone = timezone
        return HttpResponse.json<SettingsRead>({ timezone })
      }),

      this.route('delete', '/tasks/{task_id}', ({ params }) => {
        const task = this.taskFromPath(params.task_id)
        if (task instanceof Response) return task

        this.state.tasks = this.state.tasks.filter((t) => t.id !== task.id)
        this.renumber(task.column_id)
        return new HttpResponse(null, { status: 204 })
      }),
    ]
  }

  /**
   * The Task a `/tasks/{task_id}` request names, or the response to send
   * instead: FastAPI's own 422 for an id that isn't a number, or a 404.
   */
  private taskFromPath(taskId: unknown): TaskRead | Response {
    const id = Number(taskId)
    if (typeof taskId !== 'string' || !/^-?\d+$/.test(taskId)) {
      return HttpResponse.json<HTTPValidationError>(
        {
          detail: [
            {
              loc: ['path', 'task_id'],
              msg: 'Input should be a valid integer, unable to parse string as an integer',
              type: 'int_parsing',
            },
          ],
        },
        { status: 422 },
      )
    }
    return this.state.tasks.find((task) => task.id === id) ?? errorResponse(404, 'Task not found')
  }

  /** Re-numbers a Column's Positions from zero, keeping their order. */
  private renumber(columnId: number): void {
    this.tasksIn(columnId).forEach((task, position) => {
      task.position = position
    })
  }

  private firstColumn(): ColumnSummary | undefined {
    return [...this.state.columns].sort((a, b) => a.order_index - b.order_index)[0]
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

/** One field's rules, as openapi.json states them for a request body. */
interface FieldRule {
  type: 'string' | 'integer'
  required?: boolean
  nullable?: boolean
  /** Counted in code points, as Pydantic does. */
  minLength?: number
  maxLength?: number
  /** For integers. */
  minimum?: number
}

/** `ColumnRename` in openapi.json. */
const COLUMN_RENAME_RULES: Record<string, FieldRule> = {
  name: { type: 'string', required: true, minLength: 1, maxLength: 50 },
}

/** `TaskCreate` in openapi.json. */
const TASK_CREATE_RULES: Record<string, FieldRule> = {
  title: { type: 'string', required: true, minLength: 1, maxLength: 200 },
  description: { type: 'string', nullable: true, maxLength: 10_000 },
  column_id: { type: 'integer', nullable: true },
}

/** `TaskEdit` in openapi.json: the title may be left out but never `null`. */
const TASK_EDIT_RULES: Record<string, FieldRule> = {
  title: { type: 'string', minLength: 1, maxLength: 200 },
  description: { type: 'string', nullable: true, maxLength: 10_000 },
}

/** `TaskMove` in openapi.json. */
const TASK_MOVE_RULES: Record<string, FieldRule> = {
  column_id: { type: 'integer', required: true },
  position: { type: 'integer', nullable: true, minimum: 0 },
}

/** `SettingsUpdate` in openapi.json. */
const SETTINGS_UPDATE_RULES: Record<string, FieldRule> = {
  timezone: { type: 'string', required: true },
}

/**
 * Checks a request body the way the API's Pydantic models do: only the
 * listed fields (`additionalProperties: false`), each of its type and length.
 */
function checkBody(body: unknown, rules: Record<string, FieldRule>): FieldError[] {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return [{ loc: ['body'], msg: 'Input should be an object', type: 'model_type' }]
  }
  const fields = body as Record<string, unknown>
  const errors: FieldError[] = Object.keys(fields)
    .filter((field) => !(field in rules))
    .map((field) => ({
      loc: ['body', field],
      msg: 'Extra inputs are not permitted',
      type: 'extra_forbidden',
    }))

  for (const [field, rule] of Object.entries(rules)) {
    const error = checkField(fields[field], field in fields, rule)
    if (error !== null) errors.push({ loc: ['body', field], ...error })
  }
  return errors
}

function checkField(
  value: unknown,
  present: boolean,
  rule: FieldRule,
): { msg: string; type: string } | null {
  if (!present) return rule.required ? { msg: 'Field required', type: 'missing' } : null
  if (value === null) {
    if (rule.nullable) return null
    return rule.type === 'integer'
      ? { msg: 'Input should be a valid integer', type: 'int_type' }
      : { msg: 'Input should be a valid string', type: 'string_type' }
  }
  if (rule.type === 'integer') {
    if (!Number.isInteger(value))
      return { msg: 'Input should be a valid integer', type: 'int_type' }
    if (rule.minimum !== undefined && (value as number) < rule.minimum) {
      return {
        msg: `Input should be greater than or equal to ${rule.minimum}`,
        type: 'greater_than_equal',
      }
    }
    return null
  }
  if (typeof value !== 'string') {
    return { msg: 'Input should be a valid string', type: 'string_type' }
  }
  const length = [...value].length
  if (rule.minLength !== undefined && length < rule.minLength) {
    return {
      msg: `String should have at least ${rule.minLength} character${rule.minLength === 1 ? '' : 's'}`,
      type: 'string_too_short',
    }
  }
  if (rule.maxLength !== undefined && length > rule.maxLength) {
    return {
      msg: `String should have at most ${rule.maxLength} characters`,
      type: 'string_too_long',
    }
  }
  return null
}

type TaskSort = Schemas['TaskSort']
type SortOrder = Schemas['SortOrder']
const TASK_SORTS: readonly TaskSort[] = ['created_at', 'modified_at', 'column', 'title']

interface TaskListQuery {
  columnIds: number[]
  q: string | undefined
  sort: TaskSort
  order: SortOrder
  offset: number
  limit: number
  /** Inclusive bounds, as epoch milliseconds, or undefined for an open end. */
  createdFrom: number | undefined
  createdTo: number | undefined
  modifiedFrom: number | undefined
  modifiedTo: number | undefined
}

/** Reads `GET /tasks`'s query parameters with the API's defaults and limits. */
function readTaskListQuery(params: URLSearchParams): TaskListQuery | { errors: FieldError[] } {
  const errors: FieldError[] = []
  const fail = (field: string, msg: string) =>
    errors.push({ loc: ['query', field], msg, type: 'value_error' })

  const sortParam = params.get('sort') ?? 'modified_at'
  const sort = TASK_SORTS.find((known) => known === sortParam)
  if (sort === undefined) fail('sort', `Input should be one of ${TASK_SORTS.join(', ')}`)
  const order = params.get('order') ?? 'desc'
  if (order !== 'asc' && order !== 'desc') fail('order', "Input should be 'asc' or 'desc'")
  const offset = Number(params.get('offset') ?? 0)
  if (!Number.isInteger(offset) || offset < 0)
    fail('offset', 'Input should be greater than or equal to 0')
  const limit = Number(params.get('limit') ?? 50)
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    fail('limit', 'Input should be between 1 and 100')
  const columnIds = params.getAll('column_id').map(Number)
  if (columnIds.some((id) => !Number.isInteger(id)))
    fail('column_id', 'Input should be a valid integer')
  // Assumed: openapi.json types these as plain strings; the API reads them
  // as datetimes, which (like every timestamp it takes) carry an offset.
  const instant = (field: string) => {
    const value = params.get(field)
    if (value === null) return undefined
    const parsed = Date.parse(value)
    if (!/T.*(Z|[+-]\d{2}:\d{2})$/.test(value) || Number.isNaN(parsed))
      fail(field, 'Input should be a valid datetime with an offset')
    return parsed
  }
  const createdFrom = instant('created_from')
  const createdTo = instant('created_to')
  const modifiedFrom = instant('modified_from')
  const modifiedTo = instant('modified_to')

  if (errors.length > 0 || sort === undefined) return { errors }
  return {
    columnIds,
    q: params.get('q') || undefined,
    sort,
    order: order as SortOrder,
    offset,
    limit,
    createdFrom,
    createdTo,
    modifiedFrom,
    modifiedTo,
  }
}

/** Whether a timestamp falls within inclusive bounds, either of which may be open. */
function within(iso: string, from: number | undefined, to: number | undefined): boolean {
  const at = Date.parse(iso)
  return (from === undefined || at >= from) && (to === undefined || at <= to)
}

/**
 * The Task List's order. `column` sorts by the Columns' Board order (the
 * Tasks in one Column keep their Position order); ties fall back to the id.
 * Assumed: openapi.json doesn't say how the API breaks ties.
 */
function compareTasks(
  a: TaskRead,
  b: TaskRead,
  sort: TaskSort,
  order: SortOrder,
  columnOrder: Map<number, number>,
): number {
  const direction = order === 'asc' ? 1 : -1
  switch (sort) {
    case 'column': {
      const byColumn = (columnOrder.get(a.column_id) ?? 0) - (columnOrder.get(b.column_id) ?? 0)
      return byColumn !== 0 ? direction * byColumn : a.position - b.position
    }
    case 'title':
      return (
        direction * a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }) || a.id - b.id
      )
    default:
      return direction * (Date.parse(a[sort]) - Date.parse(b[sort])) || a.id - b.id
  }
}

/** The 422 for a `column_id` the fake doesn't hold (openapi.json doesn't say; assumed). */
function columnNotFound() {
  return errorResponse(422, 'Validation failed', [
    { loc: ['body', 'column_id'], msg: 'Column not found', type: 'value_error' },
  ])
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
