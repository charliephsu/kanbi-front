import { describe, expect, it } from 'vitest'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { fakeKanbi } from './fake-kanbi'
import { eventually, leaveTab, mountApp, returnToTab } from './harness'

/** The Columns on screen, left to right, each with its Task titles top to bottom. */
function boardOnScreen(wrapper: VueWrapper) {
  return wrapper.findAll('section[data-column]').map((column) => ({
    name: column.find('h2').text(),
    tasks: column.findAll('article').map((task) => task.find('h3').text()),
  }))
}

describe('Board page', () => {
  it('shows the Board name and every Column in server order', async () => {
    fakeKanbi.seed({
      name: 'Home renovation',
      columns: [
        { name: 'Done', order_index: 2 },
        { name: 'Backlog', order_index: 0 },
        { name: 'Doing', order_index: 1 },
        { name: 'Parked', order_index: 3 },
      ],
    })

    const { wrapper } = await mountApp('/')

    await eventually(() => {
      expect(wrapper.find('h1').text()).toBe('Home renovation')
      expect(boardOnScreen(wrapper).map((column) => column.name)).toEqual([
        'Backlog',
        'Doing',
        'Done',
        'Parked',
      ])
    })
  })

  it("shows each Column's Tasks in Position order, top to bottom", async () => {
    fakeKanbi.seed({
      columns: [
        { name: 'To do', tasks: [{ title: 'Buy paint' }, { title: 'Book plumber' }] },
        { name: 'In progress', tasks: [] },
        {
          name: 'Done',
          tasks: [{ title: 'Strip wallpaper' }, { title: 'Fix door' }, { title: 'Sand floor' }],
        },
      ],
    })

    const { wrapper } = await mountApp('/')

    await eventually(() => {
      expect(boardOnScreen(wrapper)).toEqual([
        { name: 'To do', tasks: ['Buy paint', 'Book plumber'] },
        { name: 'In progress', tasks: [] },
        { name: 'Done', tasks: ['Strip wallpaper', 'Fix door', 'Sand floor'] },
      ])
    })
  })

  describe('Task description preview', () => {
    /** The preview shown under the Task with this title, or null when there is none. */
    function previewOf(wrapper: VueWrapper, title: string): string | null {
      const task = wrapper.findAll('article').find((article) => article.find('h3').text() === title)
      if (task === undefined) throw new Error(`No Task titled "${title}" on screen`)
      const preview = task.find('[data-task-preview]')
      return preview.exists() ? preview.element.textContent : null
    }

    it('shows the description as plain text with its line breaks kept', async () => {
      fakeKanbi.seed({
        columns: [
          {
            name: 'To do',
            tasks: [
              {
                title: 'Paint hallway',
                description: 'Buy <b>white</b> paint\nTape the skirting\nTwo coats',
              },
            ],
          },
        ],
      })

      const { wrapper } = await mountApp('/')

      await eventually(() => {
        expect(previewOf(wrapper, 'Paint hallway')).toBe(
          'Buy <b>white</b> paint\nTape the skirting\nTwo coats',
        )
      })
      // Shown as typed, never interpreted as HTML.
      expect(wrapper.find('article b').exists()).toBe(false)
    })

    it('shows no preview for a Task without a description', async () => {
      fakeKanbi.seed({
        columns: [{ name: 'To do', tasks: [{ title: 'Call landlord', description: null }] }],
      })

      const { wrapper } = await mountApp('/')

      await eventually(() => {
        expect(wrapper.find('article h3').text()).toBe('Call landlord')
      })
      expect(previewOf(wrapper, 'Call landlord')).toBeNull()
    })
  })

  it('shows a loading indicator until the Board arrives', async () => {
    fakeKanbi.seed({ name: 'Home renovation', columns: [{ name: 'To do' }] })

    const { wrapper } = await mountApp('/')

    expect(wrapper.find('[role="status"]').text()).toContain('Loading Board')
    expect(wrapper.find('h1').exists()).toBe(false)

    await eventually(() => {
      expect(wrapper.find('h1').text()).toBe('Home renovation')
    })
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
  })

  it('refetches the Board when the browser tab becomes visible again', async () => {
    fakeKanbi.seed({ columns: [{ name: 'To do', tasks: [{ title: 'Buy paint' }] }] })
    const { wrapper } = await mountApp('/')
    await eventually(() => {
      expect(boardOnScreen(wrapper)).toEqual([{ name: 'To do', tasks: ['Buy paint'] }])
    })

    // Meanwhile, the Board changes elsewhere.
    leaveTab()
    fakeKanbi.seed({
      columns: [{ name: 'Backlog', tasks: [{ title: 'Buy paint' }, { title: 'Hang shelves' }] }],
    })
    returnToTab()

    await eventually(() => {
      expect(boardOnScreen(wrapper)).toEqual([
        { name: 'Backlog', tasks: ['Buy paint', 'Hang shelves'] },
      ])
    })
  })

  it('does not refetch while the tab is hidden', async () => {
    fakeKanbi.seed({ columns: [{ name: 'To do', tasks: [{ title: 'Buy paint' }] }] })
    const { wrapper } = await mountApp('/')
    await eventually(() => {
      expect(boardOnScreen(wrapper)).toEqual([{ name: 'To do', tasks: ['Buy paint'] }])
    })

    fakeKanbi.seed({ columns: [{ name: 'Backlog', tasks: [{ title: 'Hang shelves' }] }] })
    leaveTab()
    // Give any (wrong) refetch time to land before checking it didn't.
    await new Promise((resolve) => setTimeout(resolve, 50))
    await flushPromises()

    expect(boardOnScreen(wrapper)).toEqual([{ name: 'To do', tasks: ['Buy paint'] }])
  })

  it("shows the server's reason when the Board can't be loaded", async () => {
    fakeKanbi.failNext(
      { kind: 'server', status: 503, detail: 'Database is restarting' },
      { method: 'GET', path: '/api/v1/board' },
    )

    const { wrapper } = await mountApp('/')

    await eventually(() => {
      expect(wrapper.text()).toContain('Database is restarting')
    })
    expect(wrapper.find('h1').exists()).toBe(false)
  })
})
