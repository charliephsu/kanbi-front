import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { http, HttpResponse } from 'msw'
import { FAKE_API_BASE_URL, fakeKanbi, fakeKanbiServer, type FakeFailure } from './fake-kanbi'
import { clickButton, eventually, mountApp, toastsOnScreen, type AppWrapper } from './harness'

/** The Timezone picker's field, which shows the chosen Timezone. */
function timezoneField(wrapper: AppWrapper) {
  return wrapper.get<HTMLInputElement>('input[aria-label="Timezone"]')
}

/** Focuses the Timezone picker and types into it, as a user would. */
async function typeInPicker(wrapper: AppWrapper, text: string) {
  const field = timezoneField(wrapper)
  field.element.focus()
  await field.trigger('focus')
  await field.setValue(text)
}

/** Types into the Timezone picker and chooses the option with this name. */
async function chooseTimezone(wrapper: AppWrapper, search: string, zone: string) {
  await typeInPicker(wrapper, search)
  let option: Element | undefined
  await eventually(() => {
    option = [...document.querySelectorAll('[role="option"]')].find(
      (candidate) => candidate.textContent?.trim() === zone,
    )
    expect(option).toBeDefined()
  })
  option?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await flushPromises()
}

/** The Timezone options the picker offers right now. */
function offeredZones(): string[] {
  return [...document.querySelectorAll('[role="option"]')].map(
    (option) => option.textContent?.trim() ?? '',
  )
}

describe('Settings page', () => {
  it('shows the Timezone stored on the server', async () => {
    fakeKanbi.state.timezone = 'Asia/Tokyo'

    const { wrapper } = await mountApp('/settings')

    await eventually(() => expect(timezoneField(wrapper).element.value).toBe('Asia/Tokyo'))
  })

  it('offers every time zone, narrowed by what is typed', async () => {
    const { wrapper } = await mountApp('/settings')
    await eventually(() => expect(timezoneField(wrapper).element.value).toBe('UTC'))

    await typeInPicker(wrapper, 'tokyo')

    await eventually(() => expect(offeredZones()).toEqual(['Asia/Tokyo']))
  })

  it('offers UTC, the API default, and saves it', async () => {
    fakeKanbi.state.timezone = 'Asia/Tokyo'
    const { wrapper } = await mountApp('/settings')
    await eventually(() => expect(timezoneField(wrapper).element.value).toBe('Asia/Tokyo'))

    await chooseTimezone(wrapper, 'utc', 'UTC')

    await eventually(() => expect(fakeKanbi.state.timezone).toBe('UTC'))
  })

  it('saves a new Timezone chosen from the picker', async () => {
    const { wrapper } = await mountApp('/settings')
    await eventually(() => expect(timezoneField(wrapper).element.value).toBe('UTC'))

    await chooseTimezone(wrapper, 'lond', 'Europe/London')

    await eventually(() => {
      expect(timezoneField(wrapper).element.value).toBe('Europe/London')
      expect(fakeKanbi.state.timezone).toBe('Europe/London')
    })
  })

  it.each<[string, FakeFailure & { detail: string }]>([
    ['a server error', { kind: 'server', status: 500, detail: 'Settings are read-only' }],
    [
      'a 422',
      {
        kind: 'validation',
        detail: 'Timezone not allowed',
        errors: [{ loc: ['body', 'timezone'], msg: 'Not allowed', type: 'value_error' }],
      },
    ],
  ])('puts the old Timezone back and says why after %s', async (_case, failure) => {
    fakeKanbi.state.timezone = 'Asia/Tokyo'
    fakeKanbi.failNext(failure, { method: 'PATCH', path: '/api/v1/settings' })
    const { wrapper } = await mountApp('/settings')
    await eventually(() => expect(timezoneField(wrapper).element.value).toBe('Asia/Tokyo'))

    await chooseTimezone(wrapper, 'lond', 'Europe/London')

    await eventually(() => {
      expect(toastsOnScreen()).toContain(failure.detail)
      expect(timezoneField(wrapper).element.value).toBe('Asia/Tokyo')
    })
    expect(fakeKanbi.state.timezone).toBe('Asia/Tokyo')
  })

  it('says when the Settings could not be loaded, and loads them on Retry', async () => {
    fakeKanbi.state.timezone = 'Asia/Tokyo'
    fakeKanbi.failUntilHealed(
      { kind: 'server', status: 503, detail: 'Settings unavailable' },
      { method: 'GET', path: '/api/v1/settings' },
    )
    const { wrapper } = await mountApp('/settings')

    await eventually(() => expect(wrapper.text()).toContain("The Settings couldn't be loaded"))

    fakeKanbi.heal()
    await clickButton(wrapper, 'Retry')
    await eventually(() => expect(timezoneField(wrapper).element.value).toBe('Asia/Tokyo'))
  })

  it('keeps a later Timezone when an earlier change fails after it', async () => {
    // The first change is held until the second has been saved, then fails.
    let releaseFirst: () => void = () => {}
    const firstHeld = new Promise<void>((resolve) => (releaseFirst = resolve))
    let calls = 0
    fakeKanbiServer.use(
      http.patch(`${FAKE_API_BASE_URL}/api/v1/settings`, async () => {
        calls += 1
        // Any later change falls through to the fake.
        if (calls > 1) return undefined
        await firstHeld
        return HttpResponse.json({ detail: 'First change lost', errors: [] }, { status: 500 })
      }),
    )
    const { wrapper } = await mountApp('/settings')
    await eventually(() => expect(timezoneField(wrapper).element.value).toBe('UTC'))

    await chooseTimezone(wrapper, 'lond', 'Europe/London')
    await chooseTimezone(wrapper, 'tokyo', 'Asia/Tokyo')
    await eventually(() => expect(fakeKanbi.state.timezone).toBe('Asia/Tokyo'))
    releaseFirst()

    await eventually(() => expect(toastsOnScreen()).toContain('First change lost'))
    expect(timezoneField(wrapper).element.value).toBe('Asia/Tokyo')
  })

  describe('timestamps', () => {
    const BOARD = {
      columns: [
        {
          name: 'To do',
          tasks: [
            {
              id: 1,
              title: 'Buy paint',
              created_at: '2026-01-05T09:30:00Z',
              modified_at: '2026-07-05T09:30:00Z',
            },
          ],
        },
      ],
    }

    /** The Task dialog's Created and Modified facts. */
    function dialogTimes(): { created: string | undefined; modified: string | undefined } {
      const facts = Object.fromEntries(
        [...document.querySelectorAll('[role="dialog"] dt')].map((dt) => [
          dt.textContent?.trim(),
          dt.nextElementSibling?.textContent?.trim(),
        ]),
      )
      return { created: facts.Created, modified: facts.Modified }
    }

    it('shows timestamps in the Timezone, with daylight saving', async () => {
      fakeKanbi.seed(BOARD)
      fakeKanbi.state.timezone = 'America/New_York'

      await mountApp('/?task=1')

      await eventually(() => {
        expect(dialogTimes()).toEqual({
          created: '5 Jan 2026, 04:30 GMT-5',
          modified: '5 Jul 2026, 05:30 GMT-4',
        })
      })
    })

    it('shows timestamps in a newly chosen Timezone without a reload', async () => {
      fakeKanbi.seed(BOARD)
      const { wrapper, router } = await mountApp('/?task=1')
      await eventually(() => expect(dialogTimes().created).toBe('5 Jan 2026, 09:30 UTC'))

      await router.push('/settings')
      await eventually(() => expect(timezoneField(wrapper).element.value).toBe('UTC'))
      await chooseTimezone(wrapper, 'tokyo', 'Asia/Tokyo')
      await router.push('/?task=1')

      await eventually(() => expect(dialogTimes().created).toBe('5 Jan 2026, 18:30 GMT+9'))
    })
  })
})
