import { describe, expect, it } from 'vitest'
import type { DOMWrapper } from '@vue/test-utils'
import { http, HttpResponse } from 'msw'
import { columnAt, columnNamesOnScreen } from './board-screen'
import { FAKE_API_BASE_URL, fakeKanbi, fakeKanbiServer } from './fake-kanbi'
import { eventually, mountApp, toastsOnScreen } from './harness'

const THREE_COLUMNS = { columns: [{ name: 'To do' }, { name: 'Doing' }, { name: 'Done' }] }

/** Opens this Column's rename field by clicking its header, and returns the field. */
async function startRenaming(column: DOMWrapper<Element>) {
  await column.get('h2 button').trigger('click')
  return column.get<HTMLInputElement>('input[aria-label="Column name"]')
}

async function mountBoard() {
  const app = await mountApp('/')
  await eventually(() =>
    expect(columnNamesOnScreen(app.wrapper)).toEqual(['To do', 'Doing', 'Done']),
  )
  return app
}

/** What the fake server holds as the Column names, in Board order. */
function columnNamesOnServer(): string[] {
  return fakeKanbi.currentBoard()?.columns.map((column) => column.name) ?? []
}

describe('Renaming a Column', () => {
  it('saves the new name when Enter is pressed', async () => {
    fakeKanbi.seed(THREE_COLUMNS)
    const { wrapper } = await mountBoard()

    const field = await startRenaming(columnAt(wrapper, 1))
    expect(field.element.value).toBe('Doing')
    await field.setValue('In progress')
    await field.trigger('keydown', { key: 'Enter' })

    await eventually(() => {
      expect(columnNamesOnScreen(wrapper)).toEqual(['To do', 'In progress', 'Done'])
      expect(columnNamesOnServer()).toEqual(['To do', 'In progress', 'Done'])
    })
  })

  it('saves the new name when the field loses focus', async () => {
    fakeKanbi.seed(THREE_COLUMNS)
    const { wrapper } = await mountBoard()

    const field = await startRenaming(columnAt(wrapper, 0))
    await field.setValue('Backlog')
    field.element.blur()

    await eventually(() => {
      expect(columnNamesOnScreen(wrapper)).toEqual(['Backlog', 'Doing', 'Done'])
      expect(columnNamesOnServer()).toEqual(['Backlog', 'Doing', 'Done'])
    })
  })

  // jsdom doesn't turn Enter on a focused button into a click, as browsers do,
  // so this checks the header is a real button and that the field takes focus.
  it('opens the field from a header button that Enter can press, focusing the field', async () => {
    fakeKanbi.seed(THREE_COLUMNS)
    const { wrapper } = await mountBoard()

    const header = columnAt(wrapper, 2).get('h2 button')
    expect(header.element.tagName).toBe('BUTTON')
    expect(header.attributes('type')).toBe('button')
    await header.trigger('click')

    expect(columnAt(wrapper, 2).get('input[aria-label="Column name"]').element).toBe(
      document.activeElement,
    )
  })

  it('puts the old name back when Escape is pressed, without saving', async () => {
    fakeKanbi.seed(THREE_COLUMNS)
    const { wrapper } = await mountBoard()

    const field = await startRenaming(columnAt(wrapper, 1))
    await field.setValue('Something else')
    await field.trigger('keydown', { key: 'Escape' })
    field.element.blur()

    await eventually(() => {
      expect(columnNamesOnScreen(wrapper)).toEqual(['To do', 'Doing', 'Done'])
    })
    expect(columnAt(wrapper, 1).find('input').exists()).toBe(false)
    expect(columnNamesOnServer()).toEqual(['To do', 'Doing', 'Done'])
  })

  it.each([
    ['Enter', 'In progress'],
    ['Escape', 'Doing'],
  ])('puts keyboard focus back on the header after %s', async (key, nameAfter) => {
    fakeKanbi.seed(THREE_COLUMNS)
    const { wrapper } = await mountBoard()

    const field = await startRenaming(columnAt(wrapper, 1))
    await field.setValue('In progress')
    await field.trigger('keydown', { key })

    await eventually(() => {
      const header = columnAt(wrapper, 1).get('h2 button')
      expect(header.text()).toBe(nameAfter)
      expect(document.activeElement).toBe(header.element)
    })
  })

  describe('blocks a name the server would refuse, before sending it', () => {
    it.each([
      ['an empty name', '', 'Enter a name for the Column'],
      ['a name of only spaces', '   ', 'Enter a name for the Column'],
      ['a name over 50 characters', 'x'.repeat(51), 'Use 50 characters or fewer (this is 51)'],
    ])('%s', async (_case, name, reason) => {
      fakeKanbi.seed(THREE_COLUMNS)
      const { wrapper } = await mountBoard()

      const field = await startRenaming(columnAt(wrapper, 0))
      await field.setValue(name)
      await field.trigger('keydown', { key: 'Enter' })

      await eventually(() => {
        expect(columnAt(wrapper, 0).text()).toContain(reason)
      })
      // The field stays open, and nothing reached the server.
      expect(columnAt(wrapper, 0).find('input').exists()).toBe(true)
      expect(columnNamesOnServer()).toEqual(['To do', 'Doing', 'Done'])
    })

    it('counts characters as the server does, so 50 emoji are allowed', async () => {
      fakeKanbi.seed(THREE_COLUMNS)
      const { wrapper } = await mountBoard()

      const field = await startRenaming(columnAt(wrapper, 0))
      await field.setValue('🚀'.repeat(50))
      await field.trigger('keydown', { key: 'Enter' })

      await eventually(() => {
        expect(columnNamesOnServer()[0]).toBe('🚀'.repeat(50))
      })
    })

    it('accepts a name of exactly 50 characters', async () => {
      fakeKanbi.seed(THREE_COLUMNS)
      const { wrapper } = await mountBoard()

      const field = await startRenaming(columnAt(wrapper, 0))
      await field.setValue('x'.repeat(50))
      await field.trigger('keydown', { key: 'Enter' })

      await eventually(() => {
        expect(columnNamesOnServer()[0]).toBe('x'.repeat(50))
      })
    })
  })

  describe('when the server refuses the rename', () => {
    it('puts the old name back and shows the field error from a 422', async () => {
      fakeKanbi.seed(THREE_COLUMNS)
      fakeKanbi.failNext(
        {
          kind: 'validation',
          errors: [{ loc: ['body', 'name'], msg: 'That name is taken', type: 'value_error' }],
        },
        { method: 'PATCH', path: '/api/v1/columns/{column_id}' },
      )
      const { wrapper } = await mountBoard()

      const field = await startRenaming(columnAt(wrapper, 1))
      await field.setValue('Done')
      await field.trigger('keydown', { key: 'Enter' })

      await eventually(() => {
        expect(columnAt(wrapper, 1).text()).toContain('That name is taken')
      })
      // The field keeps what was typed, ready to be fixed.
      expect(columnAt(wrapper, 1).get<HTMLInputElement>('input').element.value).toBe('Done')
      expect(columnNamesOnServer()).toEqual(['To do', 'Doing', 'Done'])

      // Giving up shows the name the server still holds.
      await columnAt(wrapper, 1).get('input').trigger('keydown', { key: 'Escape' })
      expect(columnNamesOnScreen(wrapper)).toEqual(['To do', 'Doing', 'Done'])
    })

    it("puts the old name back and shows the server's detail in a toast", async () => {
      fakeKanbi.seed(THREE_COLUMNS)
      fakeKanbi.failNext(
        { kind: 'server', status: 500, detail: 'Column table is locked' },
        { method: 'PATCH', path: '/api/v1/columns/{column_id}' },
      )
      const { wrapper } = await mountBoard()

      const field = await startRenaming(columnAt(wrapper, 0))
      await field.setValue('Backlog')
      await field.trigger('keydown', { key: 'Enter' })

      await eventually(() => {
        expect(toastsOnScreen()).toContain('Column table is locked')
        expect(columnNamesOnScreen(wrapper)).toEqual(['To do', 'Doing', 'Done'])
      })
      expect(columnNamesOnServer()).toEqual(['To do', 'Doing', 'Done'])
    })

    it('puts the old name back and toasts when the Column no longer exists', async () => {
      fakeKanbi.seed(THREE_COLUMNS)
      fakeKanbi.failNext(
        { kind: 'not-found', detail: 'Column 2 was not found' },
        { method: 'PATCH', path: '/api/v1/columns/{column_id}' },
      )
      const { wrapper } = await mountBoard()

      const field = await startRenaming(columnAt(wrapper, 1))
      await field.setValue('Review')
      await field.trigger('keydown', { key: 'Enter' })

      await eventually(() => {
        expect(toastsOnScreen()).toContain('Column 2 was not found')
        expect(columnNamesOnScreen(wrapper)).toEqual(['To do', 'Doing', 'Done'])
      })
    })
  })

  it("takes the server's answer as the final name", async () => {
    fakeKanbi.seed(THREE_COLUMNS)
    // A server that tidies the name it was sent.
    fakeKanbiServer.use(
      http.patch(`${FAKE_API_BASE_URL}/api/v1/columns/:columnId`, ({ params }) =>
        HttpResponse.json({ id: Number(params.columnId), name: 'Doing (tidied)', order_index: 1 }),
      ),
    )
    const { wrapper } = await mountBoard()

    const field = await startRenaming(columnAt(wrapper, 1))
    await field.setValue('  doing  ')
    await field.trigger('keydown', { key: 'Enter' })

    await eventually(() => {
      expect(columnNamesOnScreen(wrapper)).toEqual(['To do', 'Doing (tidied)', 'Done'])
    })
  })

  it('shows the new name while the server is still answering', async () => {
    fakeKanbi.seed(THREE_COLUMNS)
    const { wrapper } = await mountBoard()

    const field = await startRenaming(columnAt(wrapper, 2))
    await field.setValue('Shipped')
    await field.trigger('keydown', { key: 'Enter' })

    // No waiting for the response: the new name is on screen straight away.
    expect(columnNamesOnScreen(wrapper)).toEqual(['To do', 'Doing', 'Shipped'])
    await eventually(() => expect(columnNamesOnServer()[2]).toBe('Shipped'))
  })
})
