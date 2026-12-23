import { test, expect, type Page } from '@playwright/test'
import { cut, WIDTH, HEIGHT } from '../../src/engine/puzzle'
import { fit, scatter } from '../../src/engine/layout'

async function startPuzzle(page: Page, challenge = false) {
  // Reproduce the cut used for the scripted drags.
  await page.addInitScript(() => {
    const rng: Crypto = window.crypto
    const random = rng.getRandomValues.bind(rng)
    rng.getRandomValues = <T extends ArrayBufferView>(values: T) => {
      if (values instanceof Uint32Array && values.length === 1) {
        values[0] = 248
        return values
      }
      return random(values)
    }
  })
  await page.goto('http://localhost:3100')
  await page.getByRole('button', { name: challenge ? 'Little Lynx' : 'Amalfi Coast' }).click()
  if (challenge) await page.getByRole('button', { name: 'Challenge' }).click()
  await page.getByRole('button', { name: 'Start puzzle' }).click()
  await expect(page.locator('.table canvas')).toBeVisible()
}

test('connect two pieces away from home and place both with one drag', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await startPuzzle(page, true)
  await page.screenshot({ path: 'test-results/table.png' })
  const { width, height, y: top } = (await page.locator('.table canvas').boundingBox())!
  const layout = cut(50, 248),
    scale = fit(width, height)
  const initial = scatter(layout, 248 ^ 751, width, height)
  const point = (id: number, dx = 0, dy = 0) => ({
    x: width / 2 + (layout.pieces[id].x + layout.w / 2 - WIDTH / 2 + dx) * scale,
    y: top + height / 2 + (layout.pieces[id].y + layout.h / 2 - HEIGHT / 2 + dy) * scale,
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
  await page.reload()
  await expect(page.locator('.table canvas')).toBeVisible()
  await drag(point(48, -500, -500), point(48, 12, 5))
  await expect(page.locator('.progress')).toContainText('2 / 50')
  await drag(point(48), point(48, -500, -500))
  await expect(page.locator('.progress')).toContainText('1 / 50')
  await drag(point(49), point(49, -500, -500))
  await expect(page.locator('.progress')).toContainText('0 / 50')
  const from = point(48, -500, -500)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.waitForTimeout(450)
  await page.mouse.move(point(48).x, point(48).y)
  await page.mouse.up()
  await expect(page.locator('.progress')).toContainText('1 / 50')
  await drag(point(49, -500, -500), point(49))
  await expect(page.locator('.progress')).toContainText('2 / 50')
  await expect(page.locator('.stats')).toContainText('20 pts')
  await expect(page.locator('.stats time')).not.toHaveText('00:00')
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
  await page.waitForTimeout(780)
  await page.screenshot({ path: 'test-results/shine.png' })
  await expect(page.getByRole('heading', { name: 'Puzzle complete' })).toBeVisible()
  await expect(page.locator('dd').nth(1)).toHaveText('55')
  await expect(page.locator('dd').nth(2)).toHaveText('968')
  await expect(page.locator('.bonuses')).toContainText('No peek +100')
  await expect(page.locator('.celebration img')).toHaveAttribute('src', '/gallery/little-lynx.webp')
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'test-results/finish.png' })
  await page.getByRole('button', { name: 'View puzzle' }).click()
  await page.screenshot({ path: 'test-results/complete.png' })
  await drag(point(12), point(12, 350, 350))
  await expect(page.locator('.progress')).toContainText('49 / 50')
  await page.locator('.print').click()
  await page.keyboard.press('Escape')
  await drag(point(12, 350, 350), point(12))
  await expect(page.locator('.bonuses')).toContainText('No peek +0')
  await expect(page.getByRole('heading', { name: 'Puzzle complete' })).toBeVisible()
  await page.getByRole('button', { name: 'View puzzle' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Complete!' })).toBeEnabled()
  await page.getByRole('button', { name: 'My progress' }).click()
  await expect(page.locator('.totals strong').first()).toHaveText('1')
  await expect(page.locator('.collection')).toContainText('Little Lynx')
  await expect(page.locator('.nextSize')).toContainText('100 pieces')
  await page.screenshot({ path: 'test-results/progress.png' })
  await page.getByRole('button', { name: 'Best times' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page.locator('tbody')).toContainText('Challenge')
  await page.keyboard.press('Escape')
  await page.mouse.dblclick(720, top + 25)
  await expect(page.locator('output')).toHaveText('200%')
  await page.getByLabel('Fit table').click()
  await expect(page.locator('output')).toHaveText('100%')
})

test('phone tables open in focus and suggest landscape without blocking play', async ({
  browser,
}) => {
  const portrait = { width: 390, height: 844 }
  const page = await browser.newPage({ viewport: portrait, isMobile: true, hasTouch: true })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const tip = page.getByText(/Rotate your phone to landscape/)
  await startPuzzle(page)
  await expect(button('Exit focus mode')).toBeVisible()
  await expect(page.locator('.window')).toHaveCount(0)
  await expect(tip).toBeVisible()
  await page.screenshot({ path: 'test-results/phone-portrait.png' })
  const canvas = page.locator('.table canvas')
  const original = await canvas.elementHandle()
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(tip).toHaveCount(0)
  await expect.poll(async () => (await canvas.boundingBox())?.height).toBe(390)
  expect(await original!.evaluate((node) => node.isConnected)).toBe(true)
  await page.screenshot({ path: 'test-results/phone-landscape.png' })
  await page.setViewportSize(portrait)
  await expect(tip).toHaveCount(0)
  await button('Exit focus mode').tap()
  await button('Puzzle gallery').tap()
  await expect(page.locator('.window')).toBeVisible()
  await button('Back to table').tap()
  await button('Got it').tap()
  await expect(tip).toHaveCount(0)
  await expect(button('Exit focus mode')).toBeVisible()
  await page.close()
})

test('pinch on a touch viewport', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  })
  await startPuzzle(page)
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
  await expect(page.locator('.rotateHint')).toHaveCount(0)
  await page.close()
})

test('move pieces between the edge tray, table and named trays', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await startPuzzle(page)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(page.locator('.table canvas')).toBeVisible()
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
  await expect(dock).toContainText('2/3')
  await button('Switch tray').click()
  await page.getByLabel('New tray').fill('Sky')
  await button('Create').click()
  await expect(dock).toContainText('Sky')
  await drag(720, 450, x, y)
  await expect(dock).toContainText('1 piece')
  await page.reload()
  await expect(dock).toContainText('Sky')
  await expect(dock).toContainText('1 piece')
  await button('Close tray').click()
  await button('Trays').click()
  await page.locator('.trayRow').filter({ hasText: 'Sky' }).click()
  await expect(dock).toContainText('1 piece')
  await drag(x, y, 720, 450)
  await expect(dock).toContainText('0 pieces')
  await button('Close tray').click()
  await expect(dock).toBeHidden()
})

test('peek dismisses itself and outlines can be hidden', async ({ page }) => {
  await startPuzzle(page)
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /peek/i })).toHaveCount(1)
  await page.locator('.print').click()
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
  await page.getByRole('button', { name: 'Amalfi Coast' }).click()
  await page.getByText('Hard · rotated').click()
  await page.getByText('Start puzzle').click()
  await expect(page.locator('.table canvas')).toBeVisible()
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
  for (let i = 0; i < 3; i++) await page.mouse.click(640, 420, { button: 'right' })
  expect((await snap()).equals(before)).toBe(true)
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

test('change the moving view and mute ambience independently of effects', async ({ page }) => {
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    const meters = new Map<AudioContext, AnalyserNode>()
    // Observe the real output mix before it reaches the speakers.
    AudioNode.prototype.connect = function (this: AudioNode, ...args: Parameters<typeof connect>) {
      if (args[0] instanceof AudioDestinationNode) {
        const ctx = this.context as AudioContext
        let meter = meters.get(ctx)
        if (!meter) {
          meter = ctx.createAnalyser()
          meter.fftSize = 16384
          meters.set(ctx, meter)
          Reflect.apply(connect, meter, [args[0]])
        }
        return Reflect.apply(connect, this, [meter])
      }
      return connect.apply(this, args)
    } as typeof connect
    Object.assign(window, {
      level: () => {
        const data = new Float32Array(16384)
        for (const meter of meters.values()) meter.getFloatTimeDomainData(data)
        return Math.max(...data)
      },
    })
  })
  await startPuzzle(page)
  const level = () => page.evaluate(() => Reflect.get(window, 'level')())
  const settings = page.getByRole('button', { name: 'Scenes and sound' })
  await settings.click()
  const ambient = page.getByRole('switch', { name: 'Ambient sound' })
  const effects = page.getByRole('switch', { name: 'Sound effects' })
  await expect(ambient).not.toBeChecked()
  await expect(effects).toBeChecked()
  await effects.click()
  await ambient.click()
  await expect.poll(level).toBeGreaterThan(0.005)
  for (const name of [
    'Rainfall',
    'Forest',
    'City lights',
    'Spring walk',
    'Alpine snow',
    'Aurora',
    'Night bloom',
    'Seaside',
  ]) {
    await page.getByRole('button', { name, exact: true }).click()
    await page.keyboard.press('Escape')
    const view = page.locator('.window canvas')
    const first = await view.screenshot()
    await page.waitForTimeout(350)
    expect((await view.screenshot()).equals(first)).toBe(false)
    await page.screenshot({ path: 'test-results/' + name.replace(' ', '-') + '.png' })
    await settings.click()
    await expect(ambient).toBeChecked()
    await expect(effects).not.toBeChecked()
    await expect.poll(level).toBeGreaterThan(0.005)
  }
  await ambient.click()
  await expect.poll(level).toBeLessThan(0.001)
  await effects.click()
  await expect(ambient).not.toBeChecked()
  await page.screenshot({ path: 'test-results/scenes.png' })
  await page.keyboard.press('Escape')
  const { width, height, y: top } = (await page.locator('.table canvas').boundingBox())!
  const layout = cut(50, 248),
    scale = fit(width, height)
  const from = scatter(layout, 248 ^ 751, width, height)[49]
  const x = (width + (WIDTH - layout.w) * scale) / 2,
    y = top + (height + (HEIGHT - layout.h) * scale) / 2
  const snapCorner = async () => {
    await page.mouse.move(x + from.x * scale, y + from.y * scale)
    await page.mouse.down()
    await page.mouse.move(x, y)
    await page.mouse.up()
    await expect(page.locator('.progress')).toContainText('1 / 50')
  }
  await snapCorner()
  await expect.poll(level, { intervals: [25] }).toBeGreaterThan(0.01)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + from.x * scale, y + from.y * scale)
  await page.mouse.up()
  await expect(page.locator('.progress')).toContainText('0 / 50')
  await settings.click()
  await effects.click()
  await page.keyboard.press('Escape')
  await expect.poll(level).toBeLessThan(0.001)
  await snapCorner()
  await page.waitForTimeout(120)
  expect(await level()).toBeLessThan(0.001)
})
