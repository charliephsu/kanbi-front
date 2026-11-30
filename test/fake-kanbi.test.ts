/**
 * Checks the fake follows API rules the app itself never exercises, so that
 * tests relying on the fake can trust it.
 */
import { describe, expect, it } from 'vitest'
import { FAKE_API_BASE_URL, FAKE_API_KEY, fakeKanbi } from './fake-kanbi'

function send(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown) {
  return fetch(`${FAKE_API_BASE_URL}/api/v1${path}`, {
    method,
    headers: { 'X-API-Key': FAKE_API_KEY, 'Content-Type': 'application/json' },
    body: body === undefined ? null : JSON.stringify(body),
  })
}

function patchColumn(columnId: number, body: unknown) {
  return send('PATCH', `/columns/${columnId}`, body)
}

function createTask(body: unknown) {
  return send('POST', '/tasks', body)
}

describe('Fake Kanbi API: renaming a Column', () => {
  it('rejects any field other than name, and changes nothing', async () => {
    fakeKanbi.seed({ columns: [{ id: 7, name: 'To do' }] })

    const response = await patchColumn(7, { name: 'Backlog', order_index: 3 })

    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({
      errors: [{ loc: ['body', 'order_index'], msg: 'Extra inputs are not permitted' }],
    })
    expect(fakeKanbi.state.columns).toEqual([{ id: 7, name: 'To do', order_index: 0 }])
  })

  it('answers 404 for a Column it does not hold', async () => {
    fakeKanbi.seed({ columns: [{ id: 7, name: 'To do' }] })

    const response = await patchColumn(99, { name: 'Backlog' })

    expect(response.status).toBe(404)
  })
})

describe('Fake Kanbi API: creating a Task', () => {
  const BOARD = {
    columns: [
      { id: 20, name: 'Doing', order_index: 1, tasks: [{ id: 30, title: 'Paint hallway' }] },
      { id: 10, name: 'To do', order_index: 0, tasks: [] },
    ],
  }

  it('puts the Task at the bottom of the given Column, with timestamps', async () => {
    fakeKanbi.seed(BOARD)

    const response = await createTask({ title: 'Fix door', description: 'Squeaks', column_id: 20 })

    expect(response.status).toBe(201)
    const task = (await response.json()) as Record<string, unknown>
    expect(task).toMatchObject({
      column_id: 20,
      position: 1,
      title: 'Fix door',
      description: 'Squeaks',
    })
    expect(typeof task.id).toBe('number')
    expect(Date.parse(task.created_at as string)).not.toBeNaN()
    expect(task.modified_at).toBe(task.created_at)
    expect(fakeKanbi.state.tasks.map((t) => t.title)).toEqual(['Paint hallway', 'Fix door'])
  })

  it('puts the Task in the first Column when none is given, with no description', async () => {
    fakeKanbi.seed(BOARD)

    const response = await createTask({ title: 'Buy paint' })

    expect(response.status).toBe(201)
    expect(await response.json()).toMatchObject({ column_id: 10, position: 0, description: null })
  })

  it.each([
    ['a missing title', {}, 'title'],
    ['an empty title', { title: '' }, 'title'],
    ['a title over 200 characters', { title: 'x'.repeat(201) }, 'title'],
    [
      'a description over 10,000 characters',
      { title: 'A', description: 'x'.repeat(10_001) },
      'description',
    ],
    ['an unknown field', { title: 'A', position: 0 }, 'position'],
    ['an unknown Column', { title: 'A', column_id: 999 }, 'column_id'],
  ])('rejects %s with a 422 naming the field, and creates nothing', async (_case, body, field) => {
    fakeKanbi.seed(BOARD)

    const response = await createTask(body)

    expect(response.status).toBe(422)
    const { errors } = (await response.json()) as { errors: { loc: unknown[] }[] }
    expect(errors.map((error) => error.loc)).toContainEqual(['body', field])
    expect(fakeKanbi.state.tasks).toHaveLength(1)
  })
})

describe('Fake Kanbi API: one Task', () => {
  const SEEDED_AT = '2026-01-05T09:30:00Z'
  const BOARD = {
    columns: [
      {
        id: 10,
        name: 'To do',
        tasks: [
          { id: 1, title: 'Buy paint', description: 'White', created_at: SEEDED_AT },
          { id: 2, title: 'Book plumber' },
          { id: 3, title: 'Fix door' },
        ],
      },
    ],
  }

  /** Each Task the fake holds in the Column, as `id@position`, top to bottom. */
  function positions(): string[] {
    return fakeKanbi.tasksIn(10).map((task) => `${task.id}@${task.position}`)
  }

  it('gets a Task, or answers 404 for one it does not hold', async () => {
    fakeKanbi.seed(BOARD)

    const found = await send('GET', '/tasks/1')
    expect(found.status).toBe(200)
    expect(await found.json()).toMatchObject({ id: 1, title: 'Buy paint', column_id: 10 })

    expect((await send('GET', '/tasks/99')).status).toBe(404)
  })

  it("answers a non-numeric id with FastAPI's own 422 shape", async () => {
    const response = await send('GET', '/tasks/abc')

    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({ detail: [{ loc: ['path', 'task_id'] }] })
  })

  it('changes only the fields sent, and moves modified_at on', async () => {
    fakeKanbi.seed(BOARD)

    const response = await send('PATCH', '/tasks/1', { title: 'Buy white paint' })

    expect(response.status).toBe(200)
    const task = (await response.json()) as Record<string, unknown>
    expect(task).toMatchObject({ title: 'Buy white paint', description: 'White' })
    expect(task.created_at).toBe(SEEDED_AT)
    expect(Date.parse(task.modified_at as string)).toBeGreaterThan(Date.parse(SEEDED_AT))
  })

  it('clears the description when sent null', async () => {
    fakeKanbi.seed(BOARD)

    await send('PATCH', '/tasks/1', { description: null })

    expect(fakeKanbi.state.tasks.find((t) => t.id === 1)).toMatchObject({
      title: 'Buy paint',
      description: null,
    })
  })

  it.each([
    ['no fields', {}, 'body'],
    ['a null title', { title: null }, 'title'],
    ['an empty title', { title: '' }, 'title'],
    ['an unknown field', { column_id: 10 }, 'column_id'],
  ])('rejects an edit with %s', async (_case, body, field) => {
    fakeKanbi.seed(BOARD)

    const response = await send('PATCH', '/tasks/1', body)

    expect(response.status).toBe(422)
    const { errors } = (await response.json()) as { errors: { loc: unknown[] }[] }
    expect(errors.map((e) => e.loc.at(-1))).toContain(field)
    expect(fakeKanbi.state.tasks.find((t) => t.id === 1)?.title).toBe('Buy paint')
  })

  it('deletes a Task and moves the Tasks below it up', async () => {
    fakeKanbi.seed(BOARD)

    const response = await send('DELETE', '/tasks/1')

    expect(response.status).toBe(204)
    expect(positions()).toEqual(['2@0', '3@1'])
    expect((await send('DELETE', '/tasks/1')).status).toBe(404)
  })
})

describe('Fake Kanbi API: moving a Task', () => {
  const BOARD = {
    columns: [
      {
        id: 10,
        name: 'To do',
        tasks: [
          { id: 1, title: 'A' },
          { id: 2, title: 'B' },
          { id: 3, title: 'C' },
        ],
      },
      {
        id: 20,
        name: 'Done',
        tasks: [
          { id: 4, title: 'D' },
          { id: 5, title: 'E' },
        ],
      },
    ],
  }

  /** Each Column's Tasks as `title@position`, top to bottom. */
  function columnsOnServer() {
    return {
      todo: fakeKanbi.tasksIn(10).map((t) => `${t.title}@${t.position}`),
      done: fakeKanbi.tasksIn(20).map((t) => `${t.title}@${t.position}`),
    }
  }

  function move(taskId: number, body: unknown) {
    return send('POST', `/tasks/${taskId}/move`, body)
  }

  it('moves a Task to a Position in another Column, re-numbering both', async () => {
    fakeKanbi.seed(BOARD)

    const response = await move(1, { column_id: 20, position: 1 })

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ id: 1, column_id: 20, position: 1 })
    expect(columnsOnServer()).toEqual({ todo: ['B@0', 'C@1'], done: ['D@0', 'A@1', 'E@2'] })
  })

  it.each([
    ['no Position', { column_id: 20 }],
    ['a null Position', { column_id: 20, position: null }],
    ['a Position past the end', { column_id: 20, position: 9 }],
  ])('puts the Task at the bottom given %s', async (_case, body) => {
    fakeKanbi.seed(BOARD)

    await move(1, body)

    expect(columnsOnServer().done).toEqual(['D@0', 'E@1', 'A@2'])
  })

  it('reorders within a Column', async () => {
    fakeKanbi.seed(BOARD)

    await move(3, { column_id: 10, position: 0 })
    expect(columnsOnServer().todo).toEqual(['C@0', 'A@1', 'B@2'])

    await move(3, { column_id: 10, position: 2 })
    expect(columnsOnServer().todo).toEqual(['A@0', 'B@1', 'C@2'])
  })

  it.each([
    ['a negative Position', { column_id: 20, position: -1 }, 'position'],
    ['an unknown Column', { column_id: 99 }, 'column_id'],
    ['no Column', { position: 0 }, 'column_id'],
  ])('rejects %s and moves nothing', async (_case, body, field) => {
    fakeKanbi.seed(BOARD)

    const response = await move(1, body)

    expect(response.status).toBe(422)
    const { errors } = (await response.json()) as { errors: { loc: unknown[] }[] }
    expect(errors.map((e) => e.loc.at(-1))).toContain(field)
    expect(columnsOnServer().todo).toEqual(['A@0', 'B@1', 'C@2'])
  })
})

describe('Fake Kanbi API: Settings', () => {
  it('starts with UTC and stores a new Timezone', async () => {
    expect(await (await send('GET', '/settings')).json()).toEqual({ timezone: 'UTC' })

    const response = await send('PATCH', '/settings', { timezone: 'Europe/London' })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ timezone: 'Europe/London' })
    expect(fakeKanbi.state.timezone).toBe('Europe/London')
  })

  it.each([
    ['any field other than timezone', { timezone: 'UTC', locale: 'en' }, 'locale'],
    ['no Timezone', {}, 'timezone'],
    ['a Timezone that is not an IANA zone', { timezone: 'Mars/Olympus' }, 'timezone'],
  ])('rejects %s and keeps the Timezone', async (_case, body, field) => {
    fakeKanbi.state.timezone = 'Asia/Tokyo'

    const response = await send('PATCH', '/settings', body)

    expect(response.status).toBe(422)
    const { errors } = (await response.json()) as { errors: { loc: unknown[] }[] }
    expect(errors.map((e) => e.loc.at(-1))).toContain(field)
    expect(fakeKanbi.state.timezone).toBe('Asia/Tokyo')
  })
})

describe('Fake Kanbi API: the Task List', () => {
  const BOARD = {
    columns: [
      {
        id: 10,
        name: 'To do',
        tasks: [
          {
            id: 1,
            title: 'buy paint',
            description: 'White gloss',
            created_at: '2026-01-03T00:00:00Z',
            modified_at: '2026-02-01T00:00:00Z',
          },
          {
            id: 2,
            title: 'Book plumber',
            created_at: '2026-01-01T00:00:00Z',
            modified_at: '2026-02-03T00:00:00Z',
          },
        ],
      },
      {
        id: 20,
        name: 'Done',
        tasks: [
          {
            id: 3,
            title: 'Strip wallpaper',
            description: 'Hall, then PAINT',
            created_at: '2026-01-02T00:00:00Z',
            modified_at: '2026-02-02T00:00:00Z',
          },
        ],
      },
    ],
  }

  async function list(query = '') {
    const response = await send('GET', `/tasks${query}`)
    return { status: response.status, body: (await response.json()) as Record<string, unknown> }
  }

  function ids(body: Record<string, unknown>): number[] {
    return (body.items as { id: number }[]).map((task) => task.id)
  }

  it('lists every Task, most recently modified first, 50 to a page by default', async () => {
    fakeKanbi.seed(BOARD)

    const { status, body } = await list()

    expect(status).toBe(200)
    expect(ids(body)).toEqual([2, 3, 1])
    expect(body).toMatchObject({ total: 3, offset: 0, limit: 50 })
  })

  it('searches titles and descriptions, ignoring case', async () => {
    fakeKanbi.seed(BOARD)

    expect(ids((await list('?q=paint')).body)).toEqual([3, 1])
  })

  it('filters to Columns', async () => {
    fakeKanbi.seed(BOARD)

    expect(ids((await list('?column_id=10')).body)).toEqual([2, 1])
    expect(ids((await list('?column_id=10&column_id=20')).body)).toHaveLength(3)
  })

  it.each([
    ['created_at', 'asc', [2, 3, 1]],
    ['created_at', 'desc', [1, 3, 2]],
    ['modified_at', 'asc', [1, 3, 2]],
    ['title', 'asc', [2, 1, 3]],
    ['title', 'desc', [3, 1, 2]],
    ['column', 'asc', [1, 2, 3]],
    ['column', 'desc', [3, 1, 2]],
  ])('sorts by %s %s', async (sort, order, expected) => {
    fakeKanbi.seed(BOARD)

    expect(ids((await list(`?sort=${sort}&order=${order}`)).body)).toEqual(expected)
  })

  it.each([
    ['created_from', '2026-01-02T00:00:00Z', [3, 1]],
    ['created_to', '2026-01-02T00:00:00Z', [2, 3]],
    ['modified_from', '2026-02-02T00:00:00.001Z', [2]],
    ['modified_to', '2026-02-01T23:59:59.999Z', [1]],
  ])('filters on %s, counting the bound itself', async (param, bound, expected) => {
    fakeKanbi.seed(BOARD)

    const { body } = await list(`?${param}=${encodeURIComponent(bound)}`)

    expect(ids(body)).toEqual(expected)
  })

  it('combines a created range with a modified range', async () => {
    fakeKanbi.seed(BOARD)

    const { body } = await list(
      '?created_from=2026-01-02T00:00:00Z&created_to=2026-01-03T00:00:00Z' +
        '&modified_from=2026-02-02T00:00:00Z',
    )

    expect(ids(body)).toEqual([3])
  })

  it('reads bounds with an offset as the same instant in UTC', async () => {
    fakeKanbi.seed(BOARD)

    // 2026-01-02T00:00:00Z, written in New York time.
    const { body } = await list(`?created_to=${encodeURIComponent('2026-01-01T19:00:00-05:00')}`)

    expect(ids(body)).toEqual([2, 3])
  })

  it('pages, counting every match in the total', async () => {
    fakeKanbi.seed(BOARD)

    const { body } = await list('?sort=title&order=asc&offset=1&limit=1')

    expect(ids(body)).toEqual([1])
    expect(body).toMatchObject({ total: 3, offset: 1, limit: 1 })
  })

  it.each([
    ['an unknown sort', '?sort=position', 'sort'],
    ['an unknown order', '?order=up', 'order'],
    ['a limit over 100', '?limit=101', 'limit'],
    ['a limit of 0', '?limit=0', 'limit'],
    ['a negative offset', '?offset=-1', 'offset'],
    ['a created_from that is not a datetime', '?created_from=soon', 'created_from'],
    ['a modified_to that is not a datetime', '?modified_to=2026-13-45', 'modified_to'],
    ['a created_to with no offset', '?created_to=2026-01-02T00:00:00', 'created_to'],
  ])('rejects %s', async (_case, query, field) => {
    const { status, body } = await list(query)

    expect(status).toBe(422)
    expect((body.errors as { loc: unknown[] }[]).map((e) => e.loc.at(-1))).toContain(field)
  })
})
