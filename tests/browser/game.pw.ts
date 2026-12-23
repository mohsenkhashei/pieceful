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
