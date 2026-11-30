import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures'

/** A Column on the Board, found by its name. */
function column(page: Page, name: string): Locator {
  return page.getByRole('region', { name })
}

/** The Task titles in a Column, top to bottom. */
function taskTitles(column: Locator): Locator {
  return column.locator('article h3')
}

test('the Board loads, a new Task is created, and it Moves to another Column', async ({
  page,
  fakeKanbi,
}) => {
  fakeKanbi.seed({
    columns: [
      { name: 'To do', tasks: [{ title: 'Buy milk' }, { title: 'Call the bank' }] },
      { name: 'In progress', tasks: [{ title: 'Write the report' }] },
      { name: 'Done', tasks: [] },
    ],
  })
  const toDo = column(page, 'To do')
  const done = column(page, 'Done')

  await page.goto('/')

  await expect(page.locator('section[data-column] h2')).toHaveText(['To do', 'In progress', 'Done'])
  await expect(taskTitles(toDo)).toHaveText(['Buy milk', 'Call the bank'])
  await expect(taskTitles(column(page, 'In progress'))).toHaveText(['Write the report'])
  await expect(taskTitles(done)).toHaveText([])

  await toDo.getByRole('button', { name: 'Add a Task' }).click()
  await toDo.getByLabel('Title').fill('Water the plants')
  await toDo.getByRole('button', { name: 'Add Task' }).click()

  await expect(taskTitles(toDo)).toHaveText(['Buy milk', 'Call the bank', 'Water the plants'])
  // Until the server has it, the new Task is a placeholder that can't be Moved.
  await expect(toDo.locator('article[data-placeholder]')).toHaveCount(0)

  await page.getByRole('button', { name: 'Move Water the plants to…' }).click()
  await page.getByRole('menuitem', { name: 'Done' }).click()

  const expectMovedToDone = async () => {
    await expect(taskTitles(done)).toHaveText(['Water the plants'])
    await expect(taskTitles(toDo)).toHaveText(['Buy milk', 'Call the bank'])
  }
  await expectMovedToDone()

  // The Move was saved, not just shown: a fresh load still has it in Done.
  await page.reload()
  await expectMovedToDone()
})
