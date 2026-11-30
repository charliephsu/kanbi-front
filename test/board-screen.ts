/**
 * Reads the Board the way a user sees it, and works its controls the way a
 * user would. Shared by the Board page tests.
 */
import type { DOMWrapper, VueWrapper } from '@vue/test-utils'

/** The Columns on screen, left to right, each with its Task titles top to bottom. */
export function boardOnScreen(wrapper: VueWrapper) {
  return wrapper.findAll('section[data-column]').map((column) => ({
    name: column.find('h2').text(),
    tasks: column.findAll('article').map((task) => task.find('h3').text()),
  }))
}

/** The Column names on screen, left to right. */
export function columnNamesOnScreen(wrapper: VueWrapper): string[] {
  return boardOnScreen(wrapper).map((column) => column.name)
}

/** The Column at this place on the Board, counted from the left starting at zero. */
export function columnAt(wrapper: VueWrapper, index: number): DOMWrapper<Element> {
  const column = wrapper.findAll('section[data-column]')[index]
  if (column === undefined) throw new Error(`No Column at index ${index}`)
  return column
}
