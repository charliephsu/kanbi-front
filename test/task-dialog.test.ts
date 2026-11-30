import { describe, expect, it } from 'vitest'
import { DOMWrapper, flushPromises } from '@vue/test-utils'
import { http } from 'msw'
import { boardOnScreen, columnAt } from './board-screen'
import { FAKE_API_BASE_URL, fakeKanbi, fakeKanbiServer } from './fake-kanbi'
import { clickButton, eventually, fieldError, mountApp, toastsOnScreen } from './harness'

const BOARD = {
  columns: [
    {
      id: 10,
      name: 'To do',
      tasks: [
        {
          id: 1,
          title: 'Buy paint',
          description: 'White, for the hallway\nTwo tins',
          created_at: '2026-01-05T09:30:00Z',
          modified_at: '2026-02-14T17:05:00Z',
        },
        { id: 2, title: 'Book plumber' },
      ],
    },
    { id: 20, name: 'Done', tasks: [{ id: 3, title: 'Strip wallpaper' }] },
  ],
}

async function mountBoard(path = '/') {
  fakeKanbi.seed(BOARD)
  const app = await mountApp(path)
  await eventually(() => expect(boardOnScreen(app.wrapper)).toHaveLength(2))
  return app
}

/** The open Task dialog, which Quasar puts at the end of the page, or null. */
function taskDialog(): DOMWrapper<Element> | null {
  const dialog = document.querySelector('[role="dialog"]')
  return dialog === null ? null : new DOMWrapper(dialog)
}

function openTaskDialog(): DOMWrapper<Element> {
  const dialog = taskDialog()
  if (dialog === null) throw new Error('No Task dialog on screen')
  return dialog
}

function titleField() {
  return openTaskDialog().get<HTMLInputElement>('input[aria-label="Title"]')
}

function descriptionField() {
  return openTaskDialog().get<HTMLTextAreaElement>('textarea[aria-label="Description"]')
}

/** The dialog's facts, read as label and value pairs from its definition list. */
function factsIn(dialog: DOMWrapper<Element>): Record<string, string> {
  const labels = dialog.findAll('dt').map((dt) => dt.text())
  const values = dialog.findAll('dd').map((dd) => dd.text())
  return Object.fromEntries(labels.map((label, i) => [label, values[i] ?? '']))
}

/** Clicks the Task with this title on the Board. */
async function clickTask(wrapper: Awaited<ReturnType<typeof mountApp>>['wrapper'], title: string) {
  const task = wrapper.findAll('article').find((article) => article.find('h3').text() === title)
  if (task === undefined) throw new Error(`No Task titled "${title}" on the Board`)
  await task.get('h3 button').trigger('click')
}

/** Opens the Task with this title from the Board and waits for its details. */
async function openFromBoard(title: string) {
  const app = await mountBoard()
  await clickTask(app.wrapper, title)
  await eventually(() => expect(titleField().element.value).toBe(title))
  return app
}

describe('Task dialog', () => {
  it("opens from the Board, showing the Task's details, and puts it in the URL", async () => {
    const { wrapper, router } = await mountBoard()

    await clickTask(wrapper, 'Buy paint')

    await eventually(() => {
      expect(titleField().element.value).toBe('Buy paint')
      expect(descriptionField().element.value).toBe('White, for the hallway\nTwo tins')
      expect(factsIn(openTaskDialog())).toEqual({
        Column: 'To do',
        Created: '5 Jan 2026, 09:30 UTC',
        Modified: '14 Feb 2026, 17:05 UTC',
      })
    })
    expect(router.currentRoute.value.query).toEqual({ task: '1' })
  })

  it('cannot open a Task that is still being created', async () => {
    // A server that never answers the create.
    fakeKanbiServer.use(
      http.post(`${FAKE_API_BASE_URL}/api/v1/tasks`, () => new Promise<never>(() => {})),
    )
    const { wrapper, router } = await mountBoard()
    await clickButton(columnAt(wrapper, 1), 'Add a Task')
    await columnAt(wrapper, 1).get('input[aria-label="Title"]').setValue('Hang shelves')
    await columnAt(wrapper, 1).get('form').trigger('submit')

    await clickTask(wrapper, 'Hang shelves')
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({})
    expect(taskDialog()).toBeNull()
    // Not even briefly: no "Task not found" for a Task that simply isn't saved yet.
    expect(toastsOnScreen()).toBe('')
  })

  it('removes the Task from the URL when closed', async () => {
    const { wrapper, router } = await mountBoard()
    await clickTask(wrapper, 'Buy paint')
    await eventually(() => expect(titleField().element.value).toBe('Buy paint'))

    await clickButton(openTaskDialog(), 'Close')

    await eventually(() => {
      expect(router.currentRoute.value.query).toEqual({})
      expect(taskDialog()).toBeNull()
    })
  })

  it('opens the Task named in a link straight away', async () => {
    await mountBoard('/?task=3')

    await eventually(() => {
      expect(titleField().element.value).toBe('Strip wallpaper')
      expect(factsIn(openTaskDialog()).Column).toBe('Done')
    })
  })

  it.each([
    ['a Task that no longer exists', '/?task=99'],
    ['something that is not a Task id', '/?task=abc'],
  ])('says "Task not found" for %s, and takes it out of the URL', async (_case, path) => {
    const { router } = await mountBoard(path)

    await eventually(() => {
      expect(toastsOnScreen()).toContain('Task not found')
      expect(router.currentRoute.value.query).toEqual({})
      expect(taskDialog()).toBeNull()
    })
  })

  describe('editing', () => {
    function serverTask(id: number) {
      return fakeKanbi.state.tasks.find((task) => task.id === id)
    }

    it('saves a new title, shows it on the Board, and keeps the dialog open', async () => {
      const { wrapper } = await openFromBoard('Buy paint')

      await titleField().setValue('Buy white paint')
      await clickButton(openTaskDialog(), 'Save')

      await eventually(() => {
        expect(boardOnScreen(wrapper)[0]?.tasks).toEqual(['Buy white paint', 'Book plumber'])
        expect(serverTask(1)?.title).toBe('Buy white paint')
        // The dialog shows the server's new modified time.
        expect(factsIn(openTaskDialog()).Modified).not.toBe('14 Feb 2026, 17:05 UTC')
      })
    })

    it('sends only what changed, so a description changed elsewhere is kept', async () => {
      await openFromBoard('Buy paint')
      // Meanwhile, someone else changes the description.
      const task = serverTask(1)
      if (task !== undefined) task.description = 'Changed elsewhere'

      await titleField().setValue('Buy white paint')
      await clickButton(openTaskDialog(), 'Save')

      await eventually(() => expect(serverTask(1)?.title).toBe('Buy white paint'))
      expect(serverTask(1)?.description).toBe('Changed elsewhere')
    })

    it('clears the description when it is emptied', async () => {
      const { wrapper } = await openFromBoard('Buy paint')

      await descriptionField().setValue('')
      await clickButton(openTaskDialog(), 'Save')

      await eventually(() => expect(serverTask(1)?.description).toBeNull())
      expect(wrapper.find('[data-task-preview]').exists()).toBe(false)
    })

    it('blocks an empty title before sending', async () => {
      await openFromBoard('Buy paint')

      await titleField().setValue('  ')
      await clickButton(openTaskDialog(), 'Save')

      await eventually(() => expect(openTaskDialog().text()).toContain('Enter a title'))
      expect(serverTask(1)?.title).toBe('Buy paint')
    })

    it('sends nothing when nothing changed', async () => {
      await openFromBoard('Buy paint')

      await clickButton(openTaskDialog(), 'Save')
      await flushPromises()

      expect(serverTask(1)?.modified_at).toBe('2026-02-14T17:05:00Z')
    })

    it('shows the edit on the Board before the server answers', async () => {
      const { wrapper } = await openFromBoard('Buy paint')

      await titleField().setValue('Buy white paint')
      await clickButton(openTaskDialog(), 'Save')

      expect(boardOnScreen(wrapper)[0]?.tasks).toEqual(['Buy white paint', 'Book plumber'])
      await eventually(() => expect(serverTask(1)?.title).toBe('Buy white paint'))
    })

    it('rolls the Board back and shows field errors from a 422', async () => {
      fakeKanbi.failNext(
        {
          kind: 'validation',
          errors: [{ loc: ['body', 'title'], msg: 'Title is reserved', type: 'value_error' }],
        },
        { method: 'PATCH', path: '/api/v1/tasks/{task_id}' },
      )
      const { wrapper } = await openFromBoard('Buy paint')

      await titleField().setValue('Admin')
      await clickButton(openTaskDialog(), 'Save')

      await eventually(() => {
        expect(fieldError(openTaskDialog(), 'Title')).toBe('Title is reserved')
        expect(boardOnScreen(wrapper)[0]?.tasks).toEqual(['Buy paint', 'Book plumber'])
      })
      expect(titleField().element.value).toBe('Admin')
      expect(serverTask(1)?.title).toBe('Buy paint')
    })

    it("rolls the Board back and shows the server's detail in a toast", async () => {
      fakeKanbi.failNext(
        { kind: 'server', status: 500, detail: 'Edit log is full' },
        { method: 'PATCH', path: '/api/v1/tasks/{task_id}' },
      )
      const { wrapper } = await openFromBoard('Buy paint')

      await descriptionField().setValue('Gloss')
      await clickButton(openTaskDialog(), 'Save')

      await eventually(() => {
        expect(toastsOnScreen()).toContain('Edit log is full')
        expect(wrapper.find('[data-task-preview]').text()).toBe('White, for the hallway\nTwo tins')
      })
      expect(serverTask(1)?.description).toBe('White, for the hallway\nTwo tins')
    })
  })

  describe('deleting', () => {
    it('asks first, and keeps the Task if the user changes their mind', async () => {
      const { wrapper } = await openFromBoard('Buy paint')

      await clickButton(openTaskDialog(), 'Delete')
      expect(openTaskDialog().text()).toContain('Delete this Task?')
      await clickButton(openTaskDialog(), 'Keep')

      expect(openTaskDialog().text()).not.toContain('Delete this Task?')
      expect(boardOnScreen(wrapper)[0]?.tasks).toEqual(['Buy paint', 'Book plumber'])
      expect(fakeKanbi.tasksIn(10).map((task) => task.title)).toEqual(['Buy paint', 'Book plumber'])
    })

    it('removes the Task at once after confirming, and closes the dialog', async () => {
      const { wrapper, router } = await openFromBoard('Buy paint')

      await clickButton(openTaskDialog(), 'Delete')
      await clickButton(openTaskDialog(), 'Delete Task')

      // Gone from the Board before the server answers.
      expect(boardOnScreen(wrapper)[0]?.tasks).toEqual(['Book plumber'])
      await eventually(() => {
        expect(fakeKanbi.tasksIn(10).map((task) => task.title)).toEqual(['Book plumber'])
        expect(router.currentRoute.value.query).toEqual({})
        expect(taskDialog()).toBeNull()
      })
    })

    it("puts the Task back where it was and shows the server's detail when the delete fails", async () => {
      fakeKanbi.failNext(
        { kind: 'server', status: 500, detail: 'Tasks are locked' },
        { method: 'DELETE', path: '/api/v1/tasks/{task_id}' },
      )
      const { wrapper } = await openFromBoard('Buy paint')

      await clickButton(openTaskDialog(), 'Delete')
      await clickButton(openTaskDialog(), 'Delete Task')

      await eventually(() => {
        expect(toastsOnScreen()).toContain('Tasks are locked')
        expect(boardOnScreen(wrapper)[0]?.tasks).toEqual(['Buy paint', 'Book plumber'])
      })
      expect(fakeKanbi.tasksIn(10).map((task) => task.title)).toEqual(['Buy paint', 'Book plumber'])
    })

    it('leaves the Task off the Board when the server says it was already gone', async () => {
      fakeKanbi.failNext(
        { kind: 'not-found', detail: 'Task not found' },
        { method: 'DELETE', path: '/api/v1/tasks/{task_id}' },
      )
      const { wrapper } = await openFromBoard('Buy paint')

      await clickButton(openTaskDialog(), 'Delete')
      await clickButton(openTaskDialog(), 'Delete Task')

      await eventually(() => expect(toastsOnScreen()).toContain('Task not found'))
      expect(boardOnScreen(wrapper)[0]?.tasks).toEqual(['Book plumber'])
    })
  })
})
