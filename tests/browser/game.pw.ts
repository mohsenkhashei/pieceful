import { test, expect } from '@playwright/test'
import { cut, WIDTH, HEIGHT } from '../../src/engine/puzzle'
import { fit, scatter } from '../../src/engine/layout'

test('connect two pieces away from home and place both with one drag', async ({ page }) => {
  const width = 1440,
    height = 900
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await expect(page.locator('canvas')).toBeVisible()
  await page.screenshot({ path: 'test-results/table.png' })
  const layout = cut(50, 248),
    scale = fit(width, height)
  const initial = scatter(layout, 248 ^ 751, width, height)
  const point = (id: number, dx = 0, dy = 0) => ({
    x: width / 2 + (layout.pieces[id].x + layout.w / 2 - WIDTH / 2 + dx) * scale,
    y: height / 2 + (layout.pieces[id].y + layout.h / 2 - HEIGHT / 2 + dy) * scale,
  })
  async function drag(a: { x: number; y: number }, b: { x: number; y: number }) {
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    await page.mouse.move(b.x, b.y, { steps: 10 })
    await page.mouse.up()
  }
  for (const id of [48, 49]) {
    await drag(point(id, initial[id].x, initial[id].y), point(id, -500, -500))
  }
  await expect(page.locator('.progress')).toContainText('0 / 50')
  await drag(point(48, -500, -500), point(48, 12, 5))
  await expect(page.locator('.progress')).toContainText('2 / 50')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.progress')).toContainText('0 / 50')
  await drag(point(48, -500, -500), point(48, 12, 5))
  await expect(page.locator('.progress')).toContainText('2 / 50')
  // Work top to bottom through the stack so overlaps don't hide a pick.
  for (let id = 47; id >= 0; id--) {
    const from = point(id, initial[id].x, initial[id].y)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    const to = point(id)
    await page.mouse.move(to.x, to.y)
    await page.mouse.up()
  }
  await expect(page.locator('.progress')).toHaveText('Complete!')
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'test-results/complete.png' })
  await page.mouse.dblclick(720, 450)
  await expect(page.locator('output')).toHaveText('200%')
  await page.getByLabel('Fit table').click()
  await expect(page.locator('output')).toHaveText('100%')
})

test('pinch on a touch viewport', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  })
  await page.goto('http://localhost:3100')
  await expect(page.locator('canvas')).toBeVisible()
  const client = await page.context().newCDPSession(page)
  for (let i = 0; i <= 10; i++) {
    await client.send('Input.dispatchTouchEvent', {
      type: i ? 'touchMove' : 'touchStart',
      touchPoints: [
        { x: 145 - i * 5, y: 420 },
        { x: 245 + i * 5, y: 420 },
      ],
    })
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(page.locator('output')).toHaveText('200%')
  await page.close()
})

test('sort edges, move pieces through trays and undo', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(page.locator('canvas')).toBeVisible()
  await button('Edges').click()
  const dock = page.locator('.dock')
  await expect(dock).toContainText('26 pieces')
  await button('Next tray page').click()
  await expect(dock).toContainText('2/3')
  await page.screenshot({ path: 'test-results/edges.png' })
  const box = (await dock.boundingBox())!
  const x = box.x + 45,
    y = box.y + 80
  async function drag(x: number, y: number, u: number, v: number) {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(u, v, { steps: 8 })
    await page.mouse.up()
  }
  await drag(x, y, 720, 450)
  await expect(dock).toContainText('25 pieces')
  await page.keyboard.press('Control+z')
  await expect(dock).toContainText('26 pieces')
  await expect(dock).toContainText('2/3')
  await drag(x, y, 720, 450)
  await button('Switch tray').click()
  await page.getByLabel('New tray').fill('Sky')
  await button('Create').click()
  await expect(dock).toContainText('Sky')
  await drag(720, 450, x, y)
  await expect(dock).toContainText('1 piece')
  await button('Close tray').click()
  await button('Trays').click()
  await page.locator('.trayRow').filter({ hasText: 'Sky' }).click()
  await expect(dock).toContainText('1 piece')
  await button('Undo').click()
  await expect(dock).toContainText('0 pieces')
  await button('Undo').click()
  await expect(dock).toContainText('Edges')
  await button('Undo').click()
  await button('Undo').click()
  await expect(dock).toBeHidden()
  await expect(button('Undo')).toBeDisabled()
})

test('peek dismisses itself and outlines can be hidden', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('canvas')).toBeVisible()
  await page.getByLabel('Peek').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('dialog')).toBeHidden({ timeout: 5500 })
  await page.getByRole('button', { name: 'How to play' }).click()
  const outlines = page.getByLabel('Show piece outlines')
  await outlines.uncheck()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'How to play' }).click()
  await expect(outlines).not.toBeChecked()
})

test('Hard mode turns a piece by tap, right click and touch twist', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  await page.goto('http://localhost:3100')
  await expect(page.locator('canvas')).toBeVisible()
  await page.getByLabel('Choose puzzle size or restart').click()
  await page.getByText('Hard · rotated').click()
  await page.getByText('Start puzzle').click()
  await expect(page.locator('canvas')).toBeVisible()
  await page.getByRole('button', { name: 'Edges', exact: true }).click()
  const box = (await page.locator('.dock').boundingBox())!
  await page.mouse.move(box.x + 45, box.y + 85)
  await page.mouse.down()
  await page.mouse.move(640, 420, { steps: 5 })
  await page.mouse.up()
  await expect(page.locator('.dock')).toContainText('25 pieces')
  const snap = () => page.screenshot({ clip: { x: 590, y: 370, width: 100, height: 100 } })
  const before = await snap()
  await page.touchscreen.tap(640, 420)
  const turned = await snap()
  expect(turned.equals(before)).toBe(false)
  await page.keyboard.press('Control+z')
  expect((await snap()).equals(before)).toBe(true)
  await page.mouse.click(640, 420, { button: 'right' })
  expect((await snap()).equals(turned)).toBe(true)
  await page.keyboard.press('Control+z')
  const client = await page.context().newCDPSession(page)
  const first = { x: 640, y: 420 }
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [first, { x: 740, y: 420 }],
  })
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [first, { x: 640, y: 520 }],
  })
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  expect((await snap()).equals(turned)).toBe(true)
  await page.close()
})
