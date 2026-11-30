import { describe, expect, it } from 'vitest'
import { DOMWrapper, flushPromises, type VueWrapper } from '@vue/test-utils'
import { http, HttpResponse } from 'msw'
import { VueDraggable } from 'vue-draggable-plus'
import { boardOnScreen } from './board-screen'
import { FAKE_API_BASE_URL, fakeKanbi, fakeKanbiServer } from './fake-kanbi'
import { clickButton, eventually, mountApp, toastsOnScreen } from './harness'

const BOARD = {
  columns: [
    { id: 10, name: 'To do', tasks: [{ title: 'A' }, { title: 'B' }, { title: 'C' }] },
    { id: 20, name: 'Doing', tasks: [] },
    { id: 30, name: 'Done', tasks: [{ title: 'D' }, { title: 'E' }] },
  ],
}

async function mountBoard() {
  fakeKanbi.seed(BOARD)
  const app = await mountApp('/')
  await eventually(() => expect(boardOnScreen(app.wrapper)).toHaveLength(3))
  return app
}

/** Each Column's Task titles on screen, keyed by Column name. */
function tasksOnScreen(wrapper: VueWrapper): Record<string, string[]> {
  return Object.fromEntries(boardOnScreen(wrapper).map((column) => [column.name, column.tasks]))
}

/** Each Column's Task titles as the server holds them, keyed by Column name. */
function tasksOnServer(): Record<string, string[]> {
  return Object.fromEntries(
    fakeKanbi.state.columns.map((column) => [
      column.name,
      fakeKanbi.tasksIn(column.id).map((task) => task.title),
    ]),
  )
}

function taskOnScreen(wrapper: VueWrapper, title: string) {
  const task = wrapper.findAll('article').find((article) => article.find('h3').text() === title)
  if (task === undefined) throw new Error(`No Task titled "${title}" on the Board`)
  return task
}

/** Moves a Task with its "Move to…" menu, as a keyboard or touch user would. */
async function moveByMenu(wrapper: VueWrapper, title: string, columnName: string) {
  await clickButton(taskOnScreen(wrapper, title), `Move ${title} to…`)
  let choice: DOMWrapper<Element> | undefined
  await eventually(() => {
    const menu = document.querySelector('[role="menu"]')
    expect(menu).not.toBeNull()
    choice = new DOMWrapper(menu as Element)
      .findAll('[role="menuitem"]')
      .find((item) => item.text() === columnName)
    expect(choice).toBeDefined()
  })
  await choice?.trigger('click')
}

/**
 * Drags a Task to `position` in the named Column, by firing the sortable
 * component's `end` event the way SortableJS does at the end of a drag: with
 * the dragged Task and the source and target Columns' sortable elements. The
 * library itself isn't mocked; jsdom just can't perform a real drag.
 */
async function dragTask(wrapper: VueWrapper, title: string, columnName: string, position: number) {
  const sortables = wrapper.findAllComponents(VueDraggable)
  const item = taskOnScreen(wrapper, title).element as HTMLElement
  const from = sortables.find((sortable) => sortable.element.contains(item))
  const targetColumn = wrapper
    .findAll('section[data-column]')
    .find((column) => column.find('h2').text() === columnName)
  const to = sortables.find((sortable) => targetColumn?.element.contains(sortable.element))
  if (from === undefined || to === undefined) throw new Error('No such Column on the Board')
  const oldIndex = [...from.element.children].indexOf(item)
  from.vm.$emit('end', {
    item,
    from: from.element,
    to: to.element,
    oldIndex,
    newIndex: position,
    oldDraggableIndex: oldIndex,
    newDraggableIndex: position,
  })
  await flushPromises()
}

describe('Moving a Task', () => {
  describe('by dragging', () => {
    it('moves a Task to an exact Position in another Column', async () => {
      const { wrapper } = await mountBoard()

      await dragTask(wrapper, 'A', 'Done', 1)

      const expected = { 'To do': ['B', 'C'], Doing: [], Done: ['D', 'A', 'E'] }
      expect(tasksOnScreen(wrapper)).toEqual(expected)
      await eventually(() => expect(tasksOnServer()).toEqual(expected))
    })

    it('moves a Task into an empty Column', async () => {
      const { wrapper } = await mountBoard()

      await dragTask(wrapper, 'B', 'Doing', 0)

      const expected = { 'To do': ['A', 'C'], Doing: ['B'], Done: ['D', 'E'] }
      await eventually(() => {
        expect(tasksOnScreen(wrapper)).toEqual(expected)
        expect(tasksOnServer()).toEqual(expected)
      })
    })

    it('reorders a Task within its Column', async () => {
      const { wrapper } = await mountBoard()

      await dragTask(wrapper, 'C', 'To do', 0)

      const expected = { 'To do': ['C', 'A', 'B'], Doing: [], Done: ['D', 'E'] }
      expect(tasksOnScreen(wrapper)).toEqual(expected)
      await eventually(() => expect(tasksOnServer()).toEqual(expected))
    })

    it('sends nothing when a Task is dropped back where it was', async () => {
      const { wrapper } = await mountBoard()
      const before = fakeKanbi.state.tasks.map((task) => ({ ...task }))

      await dragTask(wrapper, 'B', 'To do', 1)

      expect(fakeKanbi.state.tasks).toEqual(before)
    })

    it('puts a dragged Task back when the Move fails', async () => {
      fakeKanbi.failNext(
        { kind: 'server', status: 503, detail: 'Try that drop again' },
        { method: 'POST', path: '/api/v1/tasks/{task_id}/move' },
      )
      const { wrapper } = await mountBoard()

      await dragTask(wrapper, 'C', 'To do', 0)

      const original = { 'To do': ['A', 'B', 'C'], Doing: [], Done: ['D', 'E'] }
      await eventually(() => {
        expect(toastsOnScreen()).toContain('Try that drop again')
        expect(tasksOnScreen(wrapper)).toEqual(original)
      })
    })
  })

  describe('with the "Move to…" menu', () => {
    it('lists every Column', async () => {
      const { wrapper } = await mountBoard()

      await clickButton(taskOnScreen(wrapper, 'A'), 'Move A to…')

      await eventually(() => {
        const items = [...document.querySelectorAll('[role="menu"] [role="menuitem"]')]
        expect(items.map((item) => item.textContent?.trim())).toEqual(['To do', 'Doing', 'Done'])
      })
    })

    it('moves the Task to the bottom of the chosen Column', async () => {
      const { wrapper } = await mountBoard()

      await moveByMenu(wrapper, 'A', 'Done')

      const expected = { 'To do': ['B', 'C'], Doing: [], Done: ['D', 'E', 'A'] }
      expect(tasksOnScreen(wrapper)).toEqual(expected)
      await eventually(() => expect(tasksOnServer()).toEqual(expected))
    })
  })

  it("puts the Task back where it was and shows the server's detail when the Move fails", async () => {
    fakeKanbi.failNext(
      { kind: 'server', status: 500, detail: 'Board is being rearranged' },
      { method: 'POST', path: '/api/v1/tasks/{task_id}/move' },
    )
    const { wrapper } = await mountBoard()

    await moveByMenu(wrapper, 'A', 'Done')
    expect(tasksOnScreen(wrapper).Done).toEqual(['D', 'E', 'A'])

    const original = { 'To do': ['A', 'B', 'C'], Doing: [], Done: ['D', 'E'] }
    await eventually(() => {
      expect(toastsOnScreen()).toContain('Board is being rearranged')
      expect(tasksOnScreen(wrapper)).toEqual(original)
    })
    expect(tasksOnServer()).toEqual(original)
  })

  it("takes the server's Position for the moved Task", async () => {
    // A server that puts moved Tasks at the top, whatever was asked.
    fakeKanbiServer.use(
      http.post(`${FAKE_API_BASE_URL}/api/v1/tasks/:taskId/move`, async ({ params, request }) => {
        const { column_id } = (await request.json()) as { column_id: number }
        const task = fakeKanbi.state.tasks.find((t) => t.id === Number(params.taskId))
        return HttpResponse.json({ ...task, column_id, position: 0 })
      }),
    )
    const { wrapper } = await mountBoard()

    await moveByMenu(wrapper, 'A', 'Done')

    await eventually(() => {
      expect(tasksOnScreen(wrapper)).toEqual({
        'To do': ['B', 'C'],
        Doing: [],
        Done: ['A', 'D', 'E'],
      })
    })
  })

  it('undoes only the failed Move, keeping a later one that succeeded', async () => {
    // The first Move is held until the second has been answered, then fails.
    let releaseFirst: () => void = () => {}
    const firstHeld = new Promise<void>((resolve) => (releaseFirst = resolve))
    fakeKanbiServer.use(
      http.post(
        `${FAKE_API_BASE_URL}/api/v1/tasks/:taskId/move`,
        async () => {
          await firstHeld
          return HttpResponse.json({ detail: 'First Move lost', errors: [] }, { status: 500 })
        },
        { once: true },
      ),
    )
    const { wrapper } = await mountBoard()

    await dragTask(wrapper, 'A', 'Done', 0)
    await dragTask(wrapper, 'B', 'Doing', 0)
    await eventually(() => expect(tasksOnServer().Doing).toEqual(['B']))
    releaseFirst()

    const expected = { 'To do': ['A', 'C'], Doing: ['B'], Done: ['D', 'E'] }
    await eventually(() => {
      expect(toastsOnScreen()).toContain('First Move lost')
      expect(tasksOnScreen(wrapper)).toEqual(expected)
    })
    expect(tasksOnServer()).toEqual(expected)
  })
})
