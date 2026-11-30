import { describe, expect, it } from 'vitest'
import type { DOMWrapper } from '@vue/test-utils'
import { http, HttpResponse } from 'msw'
import { boardOnScreen, columnAt } from './board-screen'
import { FAKE_API_BASE_URL, fakeKanbi, fakeKanbiServer } from './fake-kanbi'
import { clickButton, eventually, mountApp, toastsOnScreen } from './harness'

const BOARD = {
  columns: [
    { id: 10, name: 'To do', tasks: [{ title: 'Buy paint' }] },
    { id: 20, name: 'Done', tasks: [] },
  ],
}

async function mountBoard() {
  fakeKanbi.seed(BOARD)
  const app = await mountApp('/')
  await eventually(() => expect(boardOnScreen(app.wrapper)).toHaveLength(2))
  return app
}

/** The add form's fields in this Column, when the form is open. */
function formFields(column: DOMWrapper<Element>) {
  return {
    title: column.get<HTMLInputElement>('input[aria-label="Title"]'),
    description: column.get<HTMLTextAreaElement>('textarea[aria-label="Description"]'),
    submit: () => column.get('form').trigger('submit'),
  }
}

/** Opens the add form at the bottom of this Column and returns its fields. */
async function openAddForm(column: DOMWrapper<Element>) {
  await clickButton(column, 'Add a Task')
  return formFields(column)
}

/**
 * The error message tied to the field with this label, found the way a
 * screen reader finds it (`aria-errormessage`), or null when it has none.
 */
function fieldError(column: DOMWrapper<Element>, label: string): string | null {
  const field = column.get(`[aria-label="${label}"]`)
  if (field.attributes('aria-invalid') !== 'true') return null
  const messageId = field.attributes('aria-errormessage')
  return messageId === undefined ? null : (document.getElementById(messageId)?.textContent ?? null)
}

/** The Tasks the fake server holds in this Column, top to bottom. */
function tasksOnServer(columnId: number) {
  return fakeKanbi.state.tasks
    .filter((task) => task.column_id === columnId)
    .sort((a, b) => a.position - b.position)
    .map(({ title, description }) => ({ title, description }))
}

describe('Creating a Task', () => {
  it('adds the Task at the bottom of its Column, and the server holds it there', async () => {
    const { wrapper } = await mountBoard()

    const form = await openAddForm(columnAt(wrapper, 0))
    await form.title.setValue('Book plumber')
    await form.description.setValue('Kitchen tap\nBefore Friday')
    await form.submit()

    await eventually(() => {
      expect(boardOnScreen(wrapper)[0]?.tasks).toEqual(['Buy paint', 'Book plumber'])
      expect(tasksOnServer(10)).toEqual([
        { title: 'Buy paint', description: null },
        { title: 'Book plumber', description: 'Kitchen tap\nBefore Friday' },
      ])
    })
  })

  it('starts empty the next time, and puts focus back on "Add a Task"', async () => {
    const { wrapper } = await mountBoard()

    const form = await openAddForm(columnAt(wrapper, 1))
    await form.title.setValue('Hang shelves')
    await form.description.setValue('Two of them')
    await form.submit()
    await eventually(() => {
      expect(document.activeElement?.textContent?.trim()).toBe('Add a Task')
      expect(columnAt(wrapper, 1).find('form').exists()).toBe(false)
    })

    const again = await openAddForm(columnAt(wrapper, 1))
    expect(again.title.element.value).toBe('')
    expect(again.description.element.value).toBe('')
  })

  it('creates nothing when the form is cancelled', async () => {
    const { wrapper } = await mountBoard()

    const form = await openAddForm(columnAt(wrapper, 1))
    await form.title.setValue('Hang shelves')
    await clickButton(columnAt(wrapper, 1), 'Cancel')

    expect(columnAt(wrapper, 1).find('form').exists()).toBe(false)
    expect(boardOnScreen(wrapper)[1]?.tasks).toEqual([])
    expect(tasksOnServer(20)).toEqual([])
  })

  it('shows the Task straight away, before the server answers', async () => {
    const { wrapper } = await mountBoard()

    const form = await openAddForm(columnAt(wrapper, 1))
    await form.title.setValue('Hang shelves')
    await form.submit()

    // No waiting for the response.
    expect(boardOnScreen(wrapper)[1]?.tasks).toEqual(['Hang shelves'])
    await eventually(() => expect(tasksOnServer(20)).toHaveLength(1))
  })

  it("swaps in the server's Task once it answers", async () => {
    // A server that tidies the title it was sent.
    fakeKanbiServer.use(
      http.post(`${FAKE_API_BASE_URL}/api/v1/tasks`, () =>
        HttpResponse.json(
          {
            id: 99,
            column_id: 20,
            position: 0,
            title: 'Hang shelves (tidied)',
            description: null,
            created_at: '2026-11-29T10:00:00Z',
            modified_at: '2026-11-29T10:00:00Z',
          },
          { status: 201 },
        ),
      ),
    )
    const { wrapper } = await mountBoard()

    const form = await openAddForm(columnAt(wrapper, 1))
    await form.title.setValue('Hang shelves')
    await form.submit()

    await eventually(() => {
      expect(boardOnScreen(wrapper)[1]?.tasks).toEqual(['Hang shelves (tidied)'])
    })
  })

  describe('catches a Task the server would refuse, before sending it', () => {
    it.each([
      ['no title', '', '', 'Enter a title'],
      ['a title of only spaces', '   ', '', 'Enter a title'],
      [
        'a title over 200 characters',
        'x'.repeat(201),
        '',
        'Use 200 characters or fewer (this is 201)',
      ],
      [
        'a description over 10,000 characters',
        'Paint',
        'x'.repeat(10_001),
        'Use 10000 characters or fewer (this is 10001)',
      ],
    ])('%s', async (_case, title, description, reason) => {
      const { wrapper } = await mountBoard()

      const form = await openAddForm(columnAt(wrapper, 1))
      await form.title.setValue(title)
      await form.description.setValue(description)
      await form.submit()

      await eventually(() => expect(columnAt(wrapper, 1).text()).toContain(reason))
      expect(boardOnScreen(wrapper)[1]?.tasks).toEqual([])
      expect(tasksOnServer(20)).toEqual([])
    })

    it('allows a title of exactly 200 characters, counting emoji as one', async () => {
      const { wrapper } = await mountBoard()

      const form = await openAddForm(columnAt(wrapper, 1))
      await form.title.setValue('🚀'.repeat(200))
      await form.submit()

      await eventually(() => {
        expect(tasksOnServer(20)).toEqual([{ title: '🚀'.repeat(200), description: null }])
      })
    })
  })

  describe('when the server refuses the Task', () => {
    it("removes the placeholder Task and shows the server's detail in a toast", async () => {
      fakeKanbi.failNext(
        { kind: 'server', status: 500, detail: 'Task table is full' },
        { method: 'POST', path: '/api/v1/tasks' },
      )
      const { wrapper } = await mountBoard()

      const form = await openAddForm(columnAt(wrapper, 0))
      await form.title.setValue('Book plumber')
      await form.submit()
      expect(boardOnScreen(wrapper)[0]?.tasks).toEqual(['Buy paint', 'Book plumber'])

      await eventually(() => {
        expect(toastsOnScreen()).toContain('Task table is full')
        expect(boardOnScreen(wrapper)[0]?.tasks).toEqual(['Buy paint'])
      })
      expect(tasksOnServer(10)).toEqual([{ title: 'Buy paint', description: null }])
    })

    it('removes the placeholder and shows field errors from a 422 next to their fields', async () => {
      fakeKanbi.failNext(
        {
          kind: 'validation',
          errors: [
            {
              loc: ['body', 'title'],
              msg: 'Title already used in this Column',
              type: 'value_error',
            },
            {
              loc: ['body', 'description'],
              msg: 'Description has a banned word',
              type: 'value_error',
            },
          ],
        },
        { method: 'POST', path: '/api/v1/tasks' },
      )
      const { wrapper } = await mountBoard()

      const form = await openAddForm(columnAt(wrapper, 0))
      await form.title.setValue('Buy paint')
      await form.description.setValue('Some text')
      await form.submit()

      await eventually(() => {
        expect(fieldError(columnAt(wrapper, 0), 'Title')).toBe('Title already used in this Column')
        expect(fieldError(columnAt(wrapper, 0), 'Description')).toBe(
          'Description has a banned word',
        )
      })
      expect(boardOnScreen(wrapper)[0]?.tasks).toEqual(['Buy paint'])
      // What was typed is still there, ready to fix.
      const fields = formFields(columnAt(wrapper, 0))
      expect(fields.title.element.value).toBe('Buy paint')
      expect(fields.description.element.value).toBe('Some text')
      expect(tasksOnServer(10)).toEqual([{ title: 'Buy paint', description: null }])
    })

    it('shows a 422 about something other than the fields in the form', async () => {
      const { wrapper } = await mountBoard()
      // The Column goes away on the server while the Board is open.
      fakeKanbi.state.columns = fakeKanbi.state.columns.filter((column) => column.id !== 20)

      const form = await openAddForm(columnAt(wrapper, 1))
      await form.title.setValue('Hang shelves')
      await form.submit()

      await eventually(() => expect(columnAt(wrapper, 1).text()).toContain('Column not found'))
      expect(boardOnScreen(wrapper)[1]?.tasks).toEqual([])
    })

    it('removes the placeholder and toasts when the server answers 404', async () => {
      fakeKanbi.failNext(
        { kind: 'not-found', detail: 'Board went away' },
        { method: 'POST', path: '/api/v1/tasks' },
      )
      const { wrapper } = await mountBoard()

      const form = await openAddForm(columnAt(wrapper, 1))
      await form.title.setValue('Hang shelves')
      await form.submit()

      await eventually(() => {
        expect(toastsOnScreen()).toContain('Board went away')
        expect(boardOnScreen(wrapper)[1]?.tasks).toEqual([])
      })
    })

    it('keeps a new draft when an earlier Task is refused after the form was reopened', async () => {
      fakeKanbi.failNext(
        {
          kind: 'validation',
          errors: [{ loc: ['body', 'title'], msg: 'Title is reserved', type: 'value_error' }],
        },
        { method: 'POST', path: '/api/v1/tasks' },
      )
      const { wrapper } = await mountBoard()

      const first = await openAddForm(columnAt(wrapper, 1))
      await first.title.setValue('Admin')
      await first.submit()
      // Straight away, before the server answers, the user starts the next Task.
      const second = await openAddForm(columnAt(wrapper, 1))
      await second.title.setValue('Hang shelves')

      await eventually(() => {
        expect(columnAt(wrapper, 1).text()).toContain('"Admin" was not added: Title is reserved')
      })
      expect(formFields(columnAt(wrapper, 1)).title.element.value).toBe('Hang shelves')
      expect(boardOnScreen(wrapper)[1]?.tasks).toEqual([])
    })
  })
})
