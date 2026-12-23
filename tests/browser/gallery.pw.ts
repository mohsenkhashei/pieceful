import { expect, test } from '@playwright/test'
import archive from '../../src/app/archive.json'
import pictures from '../../src/app/gallery.json'

test('all gallery images load with matching puzzle dimensions and credits', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.photo')).toHaveCount(pictures.length)
  expect(new Set(pictures.map((p) => p.src)).size).toBe(pictures.length)
  for (const picture of [...pictures, ...archive]) {
    if (picture.src !== '/coast.webp') {
      expect(picture.author).toBeTruthy()
      if (picture.license === 'Unsplash License') {
        expect(picture.source).toMatch(/^https:\/\/unsplash\.com\/photos\//)
        expect(picture.licenseUrl).toBe('https://unsplash.com/license')
      } else {
        expect(picture.source).toMatch(/^https:\/\/commons\.wikimedia\.org\//)
        expect(picture.licenseUrl).toMatch(/^https:\/\/creativecommons\.org\//)
      }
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
  for (const category of ['Nature', 'Animals', 'Cozy', 'Cities', 'Racing', 'Cars']) {
    await button(category).click()
    await expect(page.locator('.photo span')).toHaveText(
      pictures.filter((p) => p.category === category).map((p) => p.title),
    )
  }
  await button('Classic Mustang').press('Enter')
  await expect(page.getByRole('link', { name: 'Jakob Owens' })).toBeVisible()
  await button('200').click()
  await button('Relax').click()
  await button('Start puzzle').click()
  await expect(page.getByLabel('Classic Mustang puzzle table')).toBeVisible()
  await expect(page.locator('.stats')).toHaveCount(0)
  await expect(page.locator('.progress')).toContainText('0 / 200')
  await button('Peek at Classic Mustang').click()
  await expect(page.locator('dialog img')).toHaveAttribute('src', '/gallery/classic-mustang.webp')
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

test('daily changes at UTC midnight, with Relax and nature detail labels independent of rotation', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-16T23:59:50Z') })
  await page.goto('/')
  await expect(page.locator('.daily time')).toHaveAttribute('datetime', '2026-01-16')
  const before = await page.locator('.daily strong').textContent()
  await page.clock.fastForward(11000)
  await expect(page.locator('.daily time')).toHaveAttribute('datetime', '2026-01-17')
  await expect(page.locator('.daily strong')).not.toHaveText(before!)
  await page.locator('.daily').click()
  await page.getByRole('button', { name: 'Relax' }).click()
  await expect(page.locator('.ranking')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Nature', exact: true }).click()
  await expect(page.locator('.detail')).toHaveText(
    ['Easy', 'Medium', 'Hard'].flatMap((t) => Array(4).fill(t)),
  )
  await page.locator('.photo').last().click()
  await expect(page.getByRole('button', { name: 'Easy · upright' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('2026 racing collection and focus mode preserve the active mobile table', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Racing').click()
  const racing = pictures.filter((p) => p.category === 'Racing')
  expect(racing.filter((p) => p.series === 'Formula 1').length).toBeGreaterThan(1)
  expect(racing.filter((p) => p.series === 'MotoGP').length).toBeGreaterThan(1)
  for (const shot of racing) expect(shot.taken).toMatch(/^2026-/)
  await expect(page.locator('.photo')).toHaveCount(racing.length)
  await page.screenshot({ path: 'test-results/racing.png' })
  await button('Márquez on Ducati').click()
  await expect(page.locator('.selection .credit')).toContainText('MotoGP · 2026-09-18')
  await button('Challenge').click()
  await button('Start puzzle').click()
  await button('Zoom in').click()
  await expect(page.locator('.zoom')).toContainText('125%')
  await button('Edges').click()
  await button('Next tray page').click()
  const pageText = await page.locator('.trayHead').textContent()
  const canvas = page.locator('.table canvas')
  const original = await canvas.elementHandle()
  await button('Focus mode').click()
  await expect(page.locator('.window')).toHaveCount(0)
  await expect(page.locator('.toolbar')).toBeHidden()
  await expect(page.locator('.stats')).toBeHidden()
  await expect(page.locator('.trayHead')).toHaveText(pageText!)
  await button('Close tray').click()
  await expect.poll(async () => (await canvas.boundingBox())?.height).toBe(844)
  expect(await original!.evaluate((node) => node.isConnected)).toBe(true)
  await page.screenshot({ path: 'test-results/focus.png' })
  await page.reload()
  await expect(button('Exit focus mode')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.zoom')).toHaveText('125%')
  await expect(page.locator('.stats')).toBeVisible()
  await page.keyboard.press('f')
  await button('Exit focus mode').click()
  await expect(page.locator('.window canvas')).toBeVisible()
})

test('move history survives a reload and contains tray drops and peeks', async ({ page }) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Amalfi Coast').click()
  await button('Hard · rotated').click()
  await button('Start puzzle').click()
  await button('Edges').click()
  const box = (await page.locator('.dock').boundingBox())!
  await page.mouse.click(box.x + 45, box.y + 85, { button: 'right' })
  await button('Peek at Amalfi Coast').click()
  await page.keyboard.press('Escape')
  await page.reload()
  await button('My progress').click()
  await button('Moves').click()
  const history = page.getByLabel('Move history')
  await expect(history.locator('li')).toHaveCount(3)
  await expect(history).toContainText('Previewed the picture')
  await expect(history).toContainText('Piece ')
  await expect(history).toContainText('Collected edge pieces')
})

test('guests can replay three pictures but cannot start a fourth', async ({ page }) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  for (const name of ['Amalfi Coast', 'Golden Valley', 'Little Lynx']) {
    await button(name).click()
    await button('Start puzzle').click()
    await expect(button('Focus mode')).toBeVisible()
    await button('Puzzle gallery').click()
  }
  await button('Classic Mustang').click()
  await expect(button('Start puzzle')).toBeDisabled()
  await page.keyboard.press('Escape')
  await button('Amalfi Coast').click()
  await expect(button('Start puzzle')).toBeEnabled()
})
