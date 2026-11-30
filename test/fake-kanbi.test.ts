/**
 * Checks the fake follows API rules the app itself never exercises, so that
 * tests relying on the fake can trust it.
 */
import { describe, expect, it } from 'vitest'
import { FAKE_API_BASE_URL, FAKE_API_KEY, fakeKanbi } from './fake-kanbi'

function patchColumn(columnId: number, body: unknown) {
  return fetch(`${FAKE_API_BASE_URL}/api/v1/columns/${columnId}`, {
    method: 'PATCH',
    headers: { 'X-API-Key': FAKE_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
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
