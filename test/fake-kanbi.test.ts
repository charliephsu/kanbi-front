/**
 * Checks the fake follows API rules the app itself never exercises, so that
 * tests relying on the fake can trust it.
 */
import { describe, expect, it } from 'vitest'
import { FAKE_API_BASE_URL, FAKE_API_KEY, fakeKanbi } from './fake-kanbi'

function send(method: 'POST' | 'PATCH', path: string, body: unknown) {
  return fetch(`${FAKE_API_BASE_URL}/api/v1${path}`, {
    method,
    headers: { 'X-API-Key': FAKE_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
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
