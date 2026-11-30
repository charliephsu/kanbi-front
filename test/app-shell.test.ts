import { describe, expect, it } from 'vitest'
import { FAKE_API_KEY, fakeKanbi } from './fake-kanbi'
import { clickButton, eventually, leaveTab, mountApp, returnToTab } from './harness'

describe('App shell', () => {
  it('navigates between Board, Task List and Settings', async () => {
    const { wrapper } = await mountApp('/')
    const nav = wrapper.get('nav[aria-label="Main"]')

    const linkTo = (label: string) => {
      const link = nav.findAll('a').find((a) => a.text().includes(label))
      if (link === undefined) throw new Error(`No "${label}" link in the navigation`)
      return link
    }

    await linkTo('Task List').trigger('click')
    await eventually(() => expect(wrapper.get('h1').text()).toBe('Task List'))

    await linkTo('Settings').trigger('click')
    await eventually(() => expect(wrapper.get('h1').text()).toBe('Settings'))

    await linkTo('Board').trigger('click')
    await eventually(() => expect(wrapper.get('h1').text()).toBe('My Board'))
  })

  describe('when the API key is rejected', () => {
    it('shows a full-page screen saying the key in .env was rejected', async () => {
      fakeKanbi.acceptedApiKey = 'some-other-key'

      const { wrapper } = await mountApp('/')

      await eventually(() => {
        expect(wrapper.get('h1').text()).toBe('The API key in .env was rejected')
      })
      expect(wrapper.find('nav[aria-label="Main"]').exists()).toBe(false)
      expect(wrapper.find('section[data-column]').exists()).toBe(false)
    })

    it('shows the Board after a Retry once the server accepts the key again', async () => {
      fakeKanbi.acceptedApiKey = 'some-other-key'
      const { wrapper } = await mountApp('/')
      await eventually(() => {
        expect(wrapper.get('h1').text()).toBe('The API key in .env was rejected')
      })

      fakeKanbi.acceptedApiKey = FAKE_API_KEY
      await clickButton(wrapper, 'Retry')

      await eventually(() => {
        expect(wrapper.get('h1').text()).toBe('My Board')
      })
      expect(wrapper.find('nav[aria-label="Main"]').exists()).toBe(true)
    })

    it('stays on the key screen when a Retry is rejected again', async () => {
      fakeKanbi.acceptedApiKey = 'some-other-key'
      const { wrapper } = await mountApp('/')
      await eventually(() => {
        expect(wrapper.get('h1').text()).toBe('The API key in .env was rejected')
      })

      await clickButton(wrapper, 'Retry')
      // The Board starts loading again...
      expect(wrapper.text()).toContain('Loading Board')

      // ...and the server still rejects the key.
      await eventually(() => {
        expect(wrapper.get('h1').text()).toBe('The API key in .env was rejected')
      })
    })

    it('switches to the key screen when a later request is rejected', async () => {
      const { wrapper } = await mountApp('/')
      await eventually(() => expect(wrapper.get('h1').text()).toBe('My Board'))

      leaveTab()
      fakeKanbi.failNext({ kind: 'unauthorized' })
      returnToTab()

      await eventually(() => {
        expect(wrapper.get('h1').text()).toBe('The API key in .env was rejected')
      })
    })
  })

  describe('when the server cannot be reached', () => {
    it('shows a full-page "Can\'t reach the server" screen', async () => {
      fakeKanbi.failUntilHealed({ kind: 'network' })

      const { wrapper } = await mountApp('/')

      await eventually(() => {
        expect(wrapper.get('h1').text()).toBe("Can't reach the server")
      })
      expect(wrapper.find('nav[aria-label="Main"]').exists()).toBe(false)
    })

    it('shows the Board after a Retry once the server is back', async () => {
      fakeKanbi.failUntilHealed({ kind: 'network' })
      const { wrapper } = await mountApp('/')
      await eventually(() => {
        expect(wrapper.get('h1').text()).toBe("Can't reach the server")
      })

      await clickButton(wrapper, 'Retry')
      await eventually(() => {
        expect(wrapper.get('h1').text()).toBe("Can't reach the server")
      })

      fakeKanbi.heal()
      await clickButton(wrapper, 'Retry')
      await eventually(() => {
        expect(wrapper.get('h1').text()).toBe('My Board')
      })
    })
  })
})
