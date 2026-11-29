import { describe, expect, it } from 'vitest'
import { eventually, mountApp } from './harness'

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
})
