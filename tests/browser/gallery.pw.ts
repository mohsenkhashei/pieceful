import { expect, test } from '@playwright/test'
import pictures from '../../src/app/gallery.json'

test('all gallery images load with matching puzzle dimensions and credits', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.photo')).toHaveCount(pictures.length)
  expect(new Set(pictures.map((p) => p.src)).size).toBe(pictures.length)
  for (const picture of pictures) {
    if (picture.src !== '/coast.webp') {
      expect(picture.author).toBeTruthy()
      expect(picture.source).toMatch(/^https:\/\/commons.wikimedia.org\//)
      expect(picture.licenseUrl).toMatch(/^https:\/\/creativecommons.org\//)
    }
    const dimensions = await page.evaluate(
      async (paths) =>
        Promise.all(
          paths.map(async (path) => {
            const image = new Image()
            image.src = path
            await image.decode().catch(() => {
              throw Error('Could not decode ' + path)
            })
            return [image.naturalWidth, image.naturalHeight]
          }),
        ),
      [picture.src, picture.thumb],
    )
    expect(dimensions, picture.title).toEqual([
      [1536, 1024],
      [480, 320],
    ])
  }
})

test('filter by category, start Relax and return from browsing with a tray intact', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  for (const category of ['Nature', 'Animals', 'Cozy', 'Cities', 'Cars']) {
    await button(category).click()
    await expect(page.locator('.photo')).toHaveText(
      pictures.filter((p) => p.category === category).map((p) => p.title),
    )
  }
  await button('Havana Red').press('Enter')
  await expect(page.getByRole('link', { name: 'Dudva' })).toBeVisible()
  await button('200').click()
  await button('Relax').click()
  await button('Start puzzle').click()
  await expect(page.getByLabel('Havana Red puzzle table')).toBeVisible()
  await expect(page.locator('.stats')).toHaveCount(0)
  await expect(page.locator('.progress')).toContainText('0 / 200')
  await button('Peek at Havana Red').click()
  await expect(page.locator('dialog img')).toHaveAttribute('src', '/gallery/havana-red.webp')
  await page.keyboard.press('Escape')
  await button('Edges').click()
  await expect(page.locator('.dock')).toContainText('56 pieces')
  await button('Puzzle gallery').click()
  await button('Amalfi Coast').click()
  await expect(page.locator('.warning')).toBeVisible()
  await page.keyboard.press('Escape')
  await button('Back to table').click()
  await expect(page.locator('.dock')).toContainText('56 pieces')
  await button('Puzzle gallery').click()
  await button('Golden Valley').click()
  await button('500').click()
  await button('Challenge').click()
  await button('Start puzzle').click()
  await expect(page.getByLabel('Golden Valley puzzle table')).toBeVisible()
  await expect(page.locator('.dock')).toBeHidden()
  await expect(page.locator('.stats')).toContainText('00:00')
  await expect(page.locator('.progress')).toContainText('0 / 500')
  await button('Puzzle gallery').click()
  await button('Paris Café').click()
  await button('100').click()
  await button('Start puzzle').click()
  await expect(page.getByLabel('Paris Café puzzle table')).toBeVisible()
  await expect(page.locator('.progress')).toContainText('0 / 100')
  await expect(page.locator('.stats')).toHaveCount(0)
})
