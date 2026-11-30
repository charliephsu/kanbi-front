import { describe, expect, it } from 'vitest'
import { DOMWrapper, flushPromises } from '@vue/test-utils'
import { fakeKanbi, type BoardSeed } from './fake-kanbi'
import { clickButton, eventually, mountApp, toastsOnScreen, type AppWrapper } from './harness'

const BOARD: BoardSeed = {
  columns: [
    {
      id: 10,
      name: 'To do',
      tasks: [
        {
          id: 1,
          title: 'Buy paint',
          description: 'White gloss',
          created_at: '2026-01-03T09:00:00Z',
          modified_at: '2026-02-01T09:00:00Z',
        },
        {
          id: 2,
          title: 'Book plumber',
          created_at: '2026-01-01T09:00:00Z',
          modified_at: '2026-02-03T09:00:00Z',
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
          description: 'Hall, then paint',
          created_at: '2026-01-02T09:00:00Z',
          modified_at: '2026-02-02T09:00:00Z',
        },
      ],
    },
  ],
}

/** A column header's label, without the sort arrow icon's ligature text. */
function headerLabel(th: { text(): string }): string {
  return th
    .text()
    .replace(/arrow_\w+/g, '')
    .trim()
}

/** The table's rows as a user reads them: each cell's text, keyed by its column header. */
function rowsOnScreen(wrapper: AppWrapper): Record<string, string>[] {
  const headers = wrapper.findAll('thead th').map(headerLabel)
  return wrapper
    .findAll('tbody tr')
    .filter((tr) => tr.findAll('td').length === headers.length)
    .map((tr) =>
      Object.fromEntries(tr.findAll('td').map((td, i) => [headers[i] ?? String(i), td.text()])),
    )
}

function titlesOnScreen(wrapper: AppWrapper): string[] {
  return rowsOnScreen(wrapper).map((row) => row.Title ?? '')
}

/** The open Task dialog. */
function dialog(): DOMWrapper<Element> {
  const element = document.querySelector('[role="dialog"]')
  if (element === null) throw new Error('No Task dialog on screen')
  return new DOMWrapper(element)
}

async function mountTaskList(path = '/tasks') {
  fakeKanbi.seed(BOARD)
  const app = await mountApp(path)
  await eventually(() => expect(rowsOnScreen(app.wrapper).length).toBeGreaterThan(0))
  return app
}

describe('Task List', () => {
  it('shows every Task with its Column and times, most recently modified first', async () => {
    const { wrapper } = await mountTaskList()

    expect(rowsOnScreen(wrapper)).toEqual([
      {
        Title: 'Book plumber',
        Column: 'To do',
        Created: '1 Jan 2026, 09:00 UTC',
        Modified: '3 Feb 2026, 09:00 UTC',
      },
      {
        Title: 'Strip wallpaper',
        Column: 'Done',
        Created: '2 Jan 2026, 09:00 UTC',
        Modified: '2 Feb 2026, 09:00 UTC',
      },
      {
        Title: 'Buy paint',
        Column: 'To do',
        Created: '3 Jan 2026, 09:00 UTC',
        Modified: '1 Feb 2026, 09:00 UTC',
      },
    ])
    expect(wrapper.text()).toContain('3 Tasks')
  })

  it('filters to one Column, and back to every Column', async () => {
    const { wrapper, router } = await mountTaskList()

    await choose(wrapper, 'Column', 'Done')
    await eventually(() => {
      expect(titlesOnScreen(wrapper)).toEqual(['Strip wallpaper'])
      expect(router.currentRoute.value.query).toEqual({ column_id: '20' })
    })

    await choose(wrapper, 'Column', 'Every Column')
    await eventually(() => expect(titlesOnScreen(wrapper)).toHaveLength(3))
    expect(router.currentRoute.value.query).toEqual({})
  })

  describe('sorting', () => {
    async function clickHeader(wrapper: AppWrapper, label: string) {
      const header = wrapper.findAll('thead th').find((th) => headerLabel(th) === label)
      if (header === undefined) throw new Error(`No "${label}" header`)
      await header.trigger('click')
    }

    it.each([
      ['Title', 'title', ['Book plumber', 'Buy paint', 'Strip wallpaper']],
      ['Created', 'created_at', ['Book plumber', 'Strip wallpaper', 'Buy paint']],
      // By the Columns' Board order, each Column's Tasks in Position order.
      ['Column', 'column', ['Buy paint', 'Book plumber', 'Strip wallpaper']],
    ])('sorts by %s, and reverses on a second click', async (label, sort, ascending) => {
      const { wrapper, router } = await mountTaskList()

      await clickHeader(wrapper, label)
      await eventually(() => {
        expect(titlesOnScreen(wrapper)).toEqual(ascending)
        expect(router.currentRoute.value.query).toEqual({ sort, order: 'asc' })
      })

      await clickHeader(wrapper, label)
      await eventually(() => {
        expect(router.currentRoute.value.query).toEqual({ sort })
        expect(titlesOnScreen(wrapper)).not.toEqual(ascending)
      })
    })

    it('switches the default (modified, newest first) to oldest first and back', async () => {
      const { wrapper, router } = await mountTaskList()

      await clickHeader(wrapper, 'Modified')
      await eventually(() => {
        expect(titlesOnScreen(wrapper)).toEqual(['Buy paint', 'Strip wallpaper', 'Book plumber'])
        expect(router.currentRoute.value.query).toEqual({ order: 'asc' })
      })

      await clickHeader(wrapper, 'Modified')
      await eventually(() => {
        expect(titlesOnScreen(wrapper)).toEqual(['Book plumber', 'Strip wallpaper', 'Buy paint'])
        expect(router.currentRoute.value.query).toEqual({})
      })
    })
  })

  describe('paging', () => {
    /** 30 Tasks, "Task 01" to "Task 30", so the title order is plain to see. */
    const MANY: BoardSeed = {
      columns: [
        {
          name: 'To do',
          tasks: Array.from({ length: 30 }, (_, i) => ({
            title: `Task ${String(i + 1).padStart(2, '0')}`,
          })),
        },
      ],
    }

    async function mountMany(path = '/tasks?sort=title&order=asc') {
      fakeKanbi.seed(MANY)
      const app = await mountApp(path)
      await eventually(() => expect(titlesOnScreen(app.wrapper).length).toBeGreaterThan(0))
      return app
    }

    it('shows 25 Tasks a page, with the total, and moves between pages', async () => {
      const { wrapper, router } = await mountMany()

      expect(titlesOnScreen(wrapper)).toHaveLength(25)
      expect(titlesOnScreen(wrapper)[0]).toBe('Task 01')
      expect(wrapper.text()).toContain('30 Tasks')

      await clickButton(wrapper, 'Next page')
      await eventually(() => {
        expect(titlesOnScreen(wrapper)).toEqual([
          'Task 26',
          'Task 27',
          'Task 28',
          'Task 29',
          'Task 30',
        ])
        expect(router.currentRoute.value.query).toMatchObject({ offset: '25' })
      })

      await clickButton(wrapper, 'Previous page')
      await eventually(() => expect(titlesOnScreen(wrapper)[0]).toBe('Task 01'))
      expect(router.currentRoute.value.query.offset).toBeUndefined()
    })

    it('restores the page and page size from a link', async () => {
      const { wrapper } = await mountMany('/tasks?sort=title&order=asc&offset=20&limit=10')

      expect(titlesOnScreen(wrapper)).toEqual([
        'Task 21',
        'Task 22',
        'Task 23',
        'Task 24',
        'Task 25',
        'Task 26',
        'Task 27',
        'Task 28',
        'Task 29',
        'Task 30',
      ])
    })

    it('steps back to the last page when a delete empties the page shown', async () => {
      const { wrapper, router } = await mountMany('/tasks?sort=title&order=asc&offset=25&limit=25')
      // Leave one Task on the last page, then delete it from the dialog.
      fakeKanbi.state.tasks = fakeKanbi.state.tasks.filter((task) => task.title <= 'Task 26')
      await wrapper.findAll('tbody tr')[0]?.trigger('click')
      await eventually(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull())
      await eventually(() => expect(dialog().text()).toContain('Delete'))
      await clickButton(dialog(), 'Delete')
      await clickButton(dialog(), 'Delete Task')

      await eventually(() => {
        expect(router.currentRoute.value.query.offset).toBeUndefined()
        expect(titlesOnScreen(wrapper)[0]).toBe('Task 01')
        expect(wrapper.text()).toContain('25 Tasks')
      })
    })

    it('lets the page size be chosen, starting again from the first page', async () => {
      const { wrapper, router } = await mountMany('/tasks?sort=title&order=asc&offset=25')
      expect(titlesOnScreen(wrapper)[0]).toBe('Task 26')

      await choose(wrapper, 'Tasks per page', '10')

      await eventually(() => {
        expect(titlesOnScreen(wrapper)).toHaveLength(10)
        expect(titlesOnScreen(wrapper)[0]).toBe('Task 01')
        expect(router.currentRoute.value.query).toEqual({
          sort: 'title',
          order: 'asc',
          limit: '10',
        })
      })
    })

    it('starts again from the first page after a new search', async () => {
      const { wrapper, router } = await mountMany('/tasks?sort=title&order=asc&offset=25')

      await wrapper.get('input[aria-label="Search"]').setValue('Task 0')

      await eventually(() => {
        expect(router.currentRoute.value.query).toEqual({
          sort: 'title',
          order: 'asc',
          q: 'Task 0',
        })
        expect(titlesOnScreen(wrapper)).toHaveLength(9)
      })
    })
  })

  describe('searching', () => {
    it('searches after a 300 ms pause in typing, and keeps it in the URL', async () => {
      const { wrapper, router } = await mountTaskList()
      const search = wrapper.get<HTMLInputElement>('input[aria-label="Search"]')

      await search.setValue('pa')
      await search.setValue('pai')
      await search.setValue('paint')
      // Still typing: nothing has changed yet.
      await wait(200)
      expect(titlesOnScreen(wrapper)).toEqual(['Book plumber', 'Strip wallpaper', 'Buy paint'])
      expect(router.currentRoute.value.query).toEqual({})

      await eventually(() => {
        expect(titlesOnScreen(wrapper)).toEqual(['Strip wallpaper', 'Buy paint'])
        expect(router.currentRoute.value.query).toEqual({ q: 'paint' })
      })
      expect(wrapper.text()).toContain('2 Tasks')
    })

    it('says so when nothing matches', async () => {
      fakeKanbi.seed(BOARD)
      const { wrapper } = await mountApp('/tasks?q=ladder')

      await eventually(() => expect(wrapper.text()).toContain('No Tasks match'))
      expect(titlesOnScreen(wrapper)).toEqual([])
      expect(wrapper.get<HTMLInputElement>('input[aria-label="Search"]').element.value).toBe(
        'ladder',
      )
    })
  })
})

/** Opens a picker by its label and chooses the option with this text. */
async function choose(wrapper: AppWrapper, label: string, optionText: string) {
  const field = wrapper.get(`[aria-label="${label}"]`)
  await field.trigger('click')
  let option: Element | undefined
  await eventually(() => {
    option = [...document.querySelectorAll('[role="option"]')].find(
      (candidate) => candidate.textContent?.trim() === optionText,
    )
    expect(option).toBeDefined()
  })
  option?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await flushPromises()
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

describe('Task List failures', () => {
  it("shows the server's reason when the Task List can't be loaded", async () => {
    fakeKanbi.seed(BOARD)
    fakeKanbi.failNext(
      { kind: 'validation', detail: 'That Column filter is not allowed' },
      { method: 'GET', path: '/api/v1/tasks' },
    )

    const { wrapper } = await mountApp('/tasks')

    await eventually(() => {
      expect(toastsOnScreen()).toContain('That Column filter is not allowed')
      expect(wrapper.text()).toContain("The Task List couldn't be loaded")
    })
  })
})

describe('Task List URL', () => {
  it('restores the whole view from a link', async () => {
    fakeKanbi.seed(BOARD)

    const { wrapper } = await mountApp('/tasks?q=paint&column_id=10&sort=title&order=asc')

    await eventually(() => expect(titlesOnScreen(wrapper)).toEqual(['Buy paint']))
    expect(wrapper.get<HTMLInputElement>('input[aria-label="Search"]').element.value).toBe('paint')
    await eventually(() =>
      expect(wrapper.get<HTMLInputElement>('[aria-label="Column"]').element.value).toBe('To do'),
    )
  })

  it('steps back and forward through earlier views', async () => {
    const { wrapper, router } = await mountTaskList()

    await choose(wrapper, 'Column', 'Done')
    await eventually(() => expect(titlesOnScreen(wrapper)).toEqual(['Strip wallpaper']))

    router.back()
    await eventually(() => {
      expect(router.currentRoute.value.query).toEqual({})
      expect(titlesOnScreen(wrapper)).toHaveLength(3)
    })

    router.forward()
    await eventually(() => expect(titlesOnScreen(wrapper)).toEqual(['Strip wallpaper']))
  })
})

describe('Task List rows', () => {
  function rowOf(wrapper: AppWrapper, title: string) {
    const row = wrapper.findAll('tbody tr').find((tr) => tr.find('td').text() === title)
    if (row === undefined) throw new Error(`No row for "${title}"`)
    return row
  }

  function dialogTitleField(): HTMLInputElement | null {
    return document.querySelector<HTMLInputElement>('[role="dialog"] input[aria-label="Title"]')
  }

  function dialogFact(label: string): string | undefined {
    const dt = [...document.querySelectorAll('[role="dialog"] dt')].find(
      (term) => term.textContent?.trim() === label,
    )
    return dt?.nextElementSibling?.textContent?.trim()
  }

  it('opens the Task dialog from a click, keeping the view in the URL', async () => {
    const { wrapper, router } = await mountTaskList('/tasks?sort=title&order=asc')

    await rowOf(wrapper, 'Buy paint').trigger('click')

    await eventually(() => {
      expect(dialogTitleField()?.value).toBe('Buy paint')
      expect(dialogFact('Column')).toBe('To do')
    })
    expect(router.currentRoute.value.query).toEqual({ sort: 'title', order: 'asc', task: '1' })
  })

  it('opens the Task dialog with Enter on a focused row', async () => {
    const { wrapper } = await mountTaskList()
    const row = rowOf(wrapper, 'Strip wallpaper')

    expect(row.attributes('tabindex')).toBe('0')
    await row.trigger('keydown', { key: 'Enter' })

    await eventually(() => expect(dialogTitleField()?.value).toBe('Strip wallpaper'))
  })

  it('shows an edit made in the dialog', async () => {
    const { wrapper } = await mountTaskList()
    await rowOf(wrapper, 'Buy paint').trigger('click')
    await eventually(() => expect(dialogTitleField()?.value).toBe('Buy paint'))

    await dialog().get('input[aria-label="Title"]').setValue('Buy white paint')
    await clickButton(dialog(), 'Save')

    await eventually(() => expect(titlesOnScreen(wrapper)).toContain('Buy white paint'))
  })

  it('drops a Task deleted in the dialog', async () => {
    const { wrapper } = await mountTaskList()
    await rowOf(wrapper, 'Buy paint').trigger('click')
    await eventually(() => expect(dialogTitleField()?.value).toBe('Buy paint'))

    await clickButton(dialog(), 'Delete')
    await clickButton(dialog(), 'Delete Task')

    await eventually(() => {
      expect(titlesOnScreen(wrapper)).toEqual(['Book plumber', 'Strip wallpaper'])
      expect(wrapper.text()).toContain('2 Tasks')
    })
  })
})

describe('Task List date ranges', () => {
  /** The date bounds of the newest `GET /tasks` the fake received. */
  function boundsSent(): Record<string, string> {
    const params = fakeKanbi.taskListQueries.at(-1)
    if (params === undefined) throw new Error('No Task List request received')
    const keys = ['created_from', 'created_to', 'modified_from', 'modified_to']
    return Object.fromEntries(
      keys.flatMap((key) => {
        const value = params.get(key)
        return value === null ? [] : [[key, value]]
      }),
    )
  }

  function dateField(wrapper: AppWrapper, label: string) {
    return wrapper.get<HTMLInputElement>(`input[aria-label="${label}"]`)
  }

  /** Picks a day in a date field, waiting until it is in the URL, as it is before a user's next pick. */
  async function pickDay(
    wrapper: AppWrapper,
    router: Awaited<ReturnType<typeof mountApp>>['router'],
    label: string,
    day: string,
  ) {
    await dateField(wrapper, label).setValue(day)
    await eventually(() => expect(Object.values(router.currentRoute.value.query)).toContain(day))
  }

  /** The Task List, with the Timezone set to New York (UTC-5, or UTC-4 in summer). */
  async function mountInNewYork(path = '/tasks') {
    fakeKanbi.seed(BOARD)
    fakeKanbi.state.timezone = 'America/New_York'
    const app = await mountApp(path)
    await eventually(() => expect(rowsOnScreen(app.wrapper).length).toBeGreaterThan(0))
    return app
  }

  it('sends a created range as whole days in the Timezone, in UTC, and keeps the days in the URL', async () => {
    const { wrapper, router } = await mountInNewYork()

    await pickDay(wrapper, router, 'Created from', '2026-12-03')
    await pickDay(wrapper, router, 'Created to', '2026-12-03')

    await eventually(() => {
      // Midnight to the last millisecond of 3 Dec in New York (UTC-5).
      expect(boundsSent()).toEqual({
        created_from: '2026-12-03T05:00:00.000Z',
        created_to: '2026-12-04T04:59:59.999Z',
      })
      expect(router.currentRoute.value.query).toEqual({
        created_from: '2026-12-03',
        created_to: '2026-12-03',
      })
    })
  })

  it('handles a modified range across the change to daylight saving', async () => {
    const { wrapper, router } = await mountInNewYork()

    // New York moves from UTC-5 to UTC-4 on 8 Mar 2026.
    await pickDay(wrapper, router, 'Modified from', '2026-03-07')
    await pickDay(wrapper, router, 'Modified to', '2026-03-09')

    await eventually(() =>
      expect(boundsSent()).toEqual({
        modified_from: '2026-03-07T05:00:00.000Z',
        modified_to: '2026-03-10T03:59:59.999Z',
      }),
    )
  })

  it('leaves either end of a range open', async () => {
    const { wrapper } = await mountInNewYork()

    await dateField(wrapper, 'Modified to').setValue('2026-02-01')

    await eventually(() => {
      expect(boundsSent()).toEqual({ modified_to: '2026-02-02T04:59:59.999Z' })
      expect(titlesOnScreen(wrapper)).toEqual(['Buy paint'])
    })
  })

  it('restores the ranges from a link, showing times in the Timezone', async () => {
    const { wrapper } = await mountInNewYork(
      '/tasks?created_from=2026-01-02&modified_to=2026-02-02',
    )

    await eventually(() => {
      expect(rowsOnScreen(wrapper)).toEqual([
        {
          Title: 'Strip wallpaper',
          Column: 'Done',
          Created: '2 Jan 2026, 04:00 GMT-5',
          Modified: '2 Feb 2026, 04:00 GMT-5',
        },
        {
          Title: 'Buy paint',
          Column: 'To do',
          Created: '3 Jan 2026, 04:00 GMT-5',
          Modified: '1 Feb 2026, 04:00 GMT-5',
        },
      ])
      expect(boundsSent()).toEqual({
        created_from: '2026-01-02T05:00:00.000Z',
        modified_to: '2026-02-03T04:59:59.999Z',
      })
    })
    expect(dateField(wrapper, 'Created from').element.value).toBe('2026-01-02')
    expect(dateField(wrapper, 'Created to').element.value).toBe('')
    expect(dateField(wrapper, 'Modified to').element.value).toBe('2026-02-02')
  })

  it('clears a range end, dropping it from the URL', async () => {
    const { wrapper, router } = await mountInNewYork('/tasks?created_from=2026-01-02')

    await dateField(wrapper, 'Created from').setValue('')

    await eventually(() => {
      expect(router.currentRoute.value.query).toEqual({})
      expect(boundsSent()).toEqual({})
      expect(titlesOnScreen(wrapper)).toHaveLength(3)
    })
  })

  it('steps back to the earlier range', async () => {
    const { wrapper, router } = await mountInNewYork('/tasks?created_from=2026-01-02')
    await pickDay(wrapper, router, 'Created from', '2026-01-03')

    router.back()

    await eventually(() => {
      expect(dateField(wrapper, 'Created from').element.value).toBe('2026-01-02')
      expect(boundsSent()).toEqual({ created_from: '2026-01-02T05:00:00.000Z' })
      expect(titlesOnScreen(wrapper)).toEqual(['Strip wallpaper', 'Buy paint'])
    })
  })

  it("offers Retry when a range can't be applied because the Timezone didn't load", async () => {
    fakeKanbi.seed(BOARD)
    fakeKanbi.state.timezone = 'America/New_York'
    fakeKanbi.failUntilHealed(
      { kind: 'validation', detail: 'Settings unavailable' },
      { method: 'GET', path: '/api/v1/settings' },
    )
    const { wrapper } = await mountApp('/tasks?created_from=2026-01-02')
    await eventually(() => expect(wrapper.text()).toContain("The Task List couldn't be loaded"))

    fakeKanbi.heal()
    await clickButton(wrapper, 'Retry')

    await eventually(() => {
      expect(titlesOnScreen(wrapper)).toEqual(['Strip wallpaper', 'Buy paint'])
      expect(boundsSent()).toEqual({ created_from: '2026-01-02T05:00:00.000Z' })
    })
  })

  it('ignores a day in the URL that is not a date', async () => {
    const { wrapper } = await mountInNewYork('/tasks?created_from=soon')

    expect(boundsSent()).toEqual({})
    expect(titlesOnScreen(wrapper)).toHaveLength(3)
  })
})
