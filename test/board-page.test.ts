import { describe, expect, it } from 'vitest'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { fakeKanbi } from './fake-kanbi'
import { clickButton, eventually, leaveTab, mountApp, returnToTab, toastsOnScreen } from './harness'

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

  describe('when the server fails with another error', () => {
    it("shows the server's detail in a toast, with a way to retry", async () => {
      fakeKanbi.failNext(
        { kind: 'server', status: 503, detail: 'Database is restarting' },
        { method: 'GET', path: '/api/v1/board' },
      )

      const { wrapper } = await mountApp('/')

      await eventually(() => {
        expect(toastsOnScreen()).toContain('Database is restarting')
      })
      expect(wrapper.find('h1').exists()).toBe(false)

      await clickButton(wrapper, 'Retry')
      await eventually(() => expect(wrapper.get('h1').text()).toBe('My Board'))
    })

    it('keeps the Board on screen when a refetch fails', async () => {
      fakeKanbi.seed({ columns: [{ name: 'To do', tasks: [{ title: 'Buy paint' }] }] })
      const { wrapper } = await mountApp('/')
      await eventually(() => {
        expect(boardOnScreen(wrapper)).toEqual([{ name: 'To do', tasks: ['Buy paint'] }])
      })

      leaveTab()
      fakeKanbi.failNext({ kind: 'server', status: 500, detail: 'Disk quota exceeded' })
      returnToTab()

      await eventually(() => {
        expect(toastsOnScreen()).toContain('Disk quota exceeded')
      })
      expect(boardOnScreen(wrapper)).toEqual([{ name: 'To do', tasks: ['Buy paint'] }])
    })
  })

  describe('when the server has no Board', () => {
    it('shows an empty state saying so', async () => {
      fakeKanbi.removeBoard()

      const { wrapper } = await mountApp('/')

      await eventually(() => {
        expect(wrapper.text()).toContain('This server has no Board yet')
      })
      expect(wrapper.find('section[data-column]').exists()).toBe(false)
      // Only the Board is missing: the rest of the app still works.
      expect(wrapper.find('nav[aria-label="Main"]').exists()).toBe(true)
    })

    it('shows the Board after a Retry once the server has one', async () => {
      fakeKanbi.removeBoard()
      const { wrapper } = await mountApp('/')
      await eventually(() => {
        expect(wrapper.text()).toContain('This server has no Board yet')
      })

      fakeKanbi.seed({ name: 'Home renovation', columns: [{ name: 'To do' }] })
      await clickButton(wrapper, 'Retry')

      await eventually(() => {
        expect(wrapper.get('h1').text()).toBe('Home renovation')
        expect(boardOnScreen(wrapper)).toEqual([{ name: 'To do', tasks: [] }])
      })
      expect(wrapper.text()).not.toContain('This server has no Board yet')
    })

    it('shows the empty state when the Board disappears while the app is open', async () => {
      const { wrapper } = await mountApp('/')
      await eventually(() => expect(wrapper.get('h1').text()).toBe('My Board'))

      leaveTab()
      fakeKanbi.removeBoard()
      returnToTab()

      await eventually(() => {
        expect(wrapper.text()).toContain('This server has no Board yet')
      })
      expect(wrapper.find('section[data-column]').exists()).toBe(false)
    })
  })
})
