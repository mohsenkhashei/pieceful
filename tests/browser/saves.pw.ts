import { cut, WIDTH, HEIGHT } from '../../src/engine/puzzle'
import { fit, scatter } from '../../src/engine/layout'
import { boardKey, dayNumber } from '../../src/saves/challenge'
import type { Profile } from '../../src/saves/profile'
import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function savedTable(page: Page) {
  return page.evaluate(async () => {
    const profile = await new Promise<Profile>((resolve, reject) => {
      const request = indexedDB.open('pieceful')
      request.onsuccess = () => {
        const db = request.result
        const read = db.transaction('profiles').objectStore('profiles').get('guest')
        read.onsuccess = () => {
          db.close()
          resolve(read.result)
        }
        read.onerror = () => reject(read.error)
      }
      request.onerror = () => reject(request.error)
    })
    const state = profile.table!.state
    state.session.elapsed = 0
    return state
  })
}

test('guest table survives closing the tab including tray page, zoom, outlines and rotation', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await button(page, 'Classic Mustang').click()
  await button(page, 'Hard · rotated').click()
  await button(page, 'Challenge').click()
  await button(page, 'Start puzzle').click()
  await expect(page.locator('.table canvas')).toBeVisible()
  await button(page, 'Scenes and sound').click()
  await button(page, 'Forest').click()
  await page.getByRole('switch', { name: 'Sound effects' }).uncheck()
  await page.keyboard.press('Escape')
  await button(page, 'How to play').click()
  await page.getByLabel('Show piece outlines').uncheck()
  await page.keyboard.press('Escape')
  await button(page, 'Edges').click()
  await button(page, 'Next tray page').click()
  const box = (await page.locator('.dock').boundingBox())!
  await page.mouse.click(box.x + 45, box.y + 85, { button: 'right' })
  await button(page, 'Zoom in').click()
  await expect(page.locator('output')).toHaveText('125%')
  await expect(page.locator('.stats time')).not.toHaveText('00:00')
  const before = await savedTable(page)
  const next = await context.newPage()
  await page.close()
  await next.goto('/')
  await expect(next.getByLabel('Classic Mustang puzzle table')).toBeVisible()
  await expect(next.locator('.stats time')).not.toHaveText('00:00')
  await expect(next.locator('.dock')).toContainText('2/3')
  await expect(next.locator('output')).toHaveText('125%')
  await button(next, 'My progress').click()
  await next.keyboard.press('Escape')
  expect(await savedTable(next)).toEqual(before)
  await button(next, 'Scenes and sound').click()
  await expect(button(next, 'Forest')).toHaveAttribute('aria-pressed', 'true')
  await expect(next.getByRole('switch', { name: 'Sound effects' })).not.toBeChecked()
  await next.keyboard.press('Escape')
  await button(next, 'How to play').click()
  await expect(next.getByLabel('Show piece outlines')).not.toBeChecked()
})

async function signIn(page: Page, email: string, create: boolean) {
  await button(page, 'My progress').click()
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    button(page, 'Test sign-in').click(),
  ])
  await popup.waitForLoadState('networkidle')
  if (create) {
    await button(popup, 'Add new account').click()
    await popup.getByRole('textbox').nth(0).fill(email)
    await popup.getByRole('textbox').nth(1).fill('Puzzle Tester')
    await button(popup, 'Sign in with Google.com').click()
  } else await popup.getByRole('listitem').filter({ hasText: email }).click()
  await expect(page.getByRole('dialog')).toBeHidden({ timeout: 10000 })
  await button(page, 'My progress').click()
  await expect(page.locator('.player')).toContainText('Synced', { timeout: 10000 })
  await page.keyboard.press('Escape')
}

test('Firebase emulators copy a guest game, sync to a fresh device and isolate guests', async ({
  page,
  browser,
}) => {
  test.skip(
    process.env.NEXT_PUBLIC_FIREBASE_EMULATORS !== '1',
    'Requires the local Firebase demo project',
  )
  test.setTimeout(35000)
  const email = 'puzzle-' + Date.now() + '@example.test'
  await page.goto('/')
  await button(page, 'Tokyo Neon').click()
  await button(page, 'Start puzzle').click()
  await expect(page.locator('.table canvas')).toBeVisible()
  await button(page, 'Edges').click()
  await signIn(page, email, true)
  await expect(page.locator('.dock')).toContainText('26 pieces')
  await page.context().setOffline(true)
  await button(page, 'Next tray page').click()
  await button(page, 'My progress').click()
  await expect(page.locator('.player')).toContainText('offline')
  await page.context().setOffline(false)
  await expect(page.locator('.player')).toContainText('Synced', { timeout: 9000 })
  const second = await browser.newPage()
  await second.goto('http://localhost:3100')
  await signIn(second, email, false)
  await expect(second.getByLabel('Tokyo Neon puzzle table')).toBeVisible()
  await expect(second.locator('.dock')).toContainText('2/3')
  await button(second, 'My progress').click()
  await button(second, 'Sign out').click()
  await expect(second.getByRole('heading', { name: 'Puzzle gallery' })).toBeVisible()
  await expect(second.locator('.table canvas')).toHaveCount(0)
  await second.close()
})

test('daily puzzle compares the same cut across accounts, with separate rankings and private awards', async ({
  page,
  browser,
  request,
}) => {
  test.skip(process.env.NEXT_PUBLIC_FIREBASE_EMULATORS !== '1', 'Requires local emulators')
  test.setTimeout(60000)
  const second = await browser.newPage()
  let src = ''
  let daily = ''
  for (const player of [page, second]) {
    await player.setViewportSize({ width: 1440, height: 900 })
    await player.goto('http://localhost:3100')
    await signIn(player, 'daily-' + Date.now() + '@example.test', true)
    await button(player, 'Daily puzzle').click()
    const image = await player.locator('.selection img').getAttribute('src')
    if (player === page) {
      src = image!
      daily = (await player.locator('.daily time').getAttribute('datetime'))!
    }
    expect(image).toBe(src)
    await expect(button(player, 'Challenge')).toHaveAttribute('aria-pressed', 'true')
    if (player === second) await expect(player.locator('.ranking li').first()).toBeVisible()
    await button(player, 'Start puzzle').click()
    await expect(player.locator('.table canvas')).toBeVisible()
    const { width, height, y: top } = (await player.locator('.table canvas').boundingBox())!
    const seed = dayNumber(daily)
    const layout = cut(50, seed),
      scale = fit(width, height)
    const initial = scatter(layout, seed ^ 751, width, height)
    for (let id = 49; id >= 0; id--) {
      const x = width / 2 + (layout.pieces[id].x + layout.w / 2 - WIDTH / 2) * scale
      const y = top + height / 2 + (layout.pieces[id].y + layout.h / 2 - HEIGHT / 2) * scale
      await player.mouse.move(x + initial[id].x * scale, y + initial[id].y * scale)
      await player.mouse.down()
      await player.mouse.move(x, y)
      await player.mouse.up()
    }
    await expect(player.locator('.ranking .mine')).toContainText('You', { timeout: 9500 })
    if (player === second)
      await expect(player.locator('.ranking')).toContainText('fastest other player')
    await button(player, 'View puzzle').click()
    await button(player, 'My progress').click()
    await button(player, 'Awards').click()
    await expect(player.locator('.awards')).toContainText('Daily streak · 1 day')
    await expect(player.locator('.earned')).toHaveCount(3)
    await player.keyboard.press('Escape')
    await button(player, 'Puzzle gallery').click()
    await expect(player.locator('.daily')).toContainText('Play again')
    await button(player, 'Daily puzzle').click()
    await button(player, '100').click()
    await expect(player.locator('.ranking .mine')).toHaveCount(0)
    await player.keyboard.press('Escape')
  }
  for (const player of [page, second]) {
    const uid = await player.evaluate(
      async () =>
        new Promise<string>((resolve, reject) => {
          const db = indexedDB.open('pieceful')
          db.onsuccess = () => {
            const keys = db.result.transaction('profiles').objectStore('profiles').getAllKeys()
            keys.onsuccess = () =>
              resolve(String(keys.result.find((k) => String(k).startsWith('demo:'))).slice(5))
            keys.onerror = reject
          }
        }),
    )
    expect(uid).toMatch(/^[A-Za-z0-9_-]{15,}$/)
    await player.close()
    for (const date of [daily, undefined]) {
      const key = boardKey({ daily: date, src, hard: false, size: 50 })
      const url =
        'http://127.0.0.1:9000/boards/' + key + '/' + uid + '.json?ns=demo-pieceful-default-rtdb'
      const row = await (await request.get(url)).json()
      expect(Object.keys(row).sort()).toEqual(['ms', 'score'])
      expect((await request.delete(url)).status()).toBe(401)
      expect((await request.delete(url, { headers: { Authorization: 'Bearer owner' } })).ok()).toBe(
        true,
      )
    }
  }
})

test('a pinch starting on a Hard piece keeps it in the tray and zoom survives rotation', async ({
  browser,
}) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })
  await page.goto('http://localhost:3100')
  await button(page, 'Porsche 911').tap()
  await button(page, 'Hard · rotated').tap()
  await button(page, 'Challenge').tap()
  await button(page, 'Start puzzle').tap()
  await expect(page.locator('.table canvas')).toBeVisible()
  await button(page, 'Exit focus mode').tap()
  await button(page, 'Edges').tap()
  const dock = page.locator('.dock')
  await expect(dock).toContainText('26 pieces')
  const box = (await dock.boundingBox())!
  const first = { x: box.x + 45, y: box.y + 79 }
  const client = await page.context().newCDPSession(page)
  const initial = await savedTable(page)
  for (const dx of [90, 180]) {
    await client.send('Input.dispatchTouchEvent', {
      type: dx === 90 ? 'touchStart' : 'touchMove',
      touchPoints: [first, { x: first.x + dx, y: first.y }],
    })
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(page.locator('output')).toHaveText('200%')
  await page.setViewportSize({ width: 667, height: 375 })
  await expect(dock).toContainText('26 pieces')
  await expect.poll(async () => (await savedTable(page)).camera.zoom).toBeCloseTo(2)
  const after = await savedTable(page)
  expect(after.puzzle).toEqual(initial.puzzle)
  expect(after.session.moves).toBe(0)
  await button(page, 'Close tray').tap()
  await expect(page.locator('output')).toHaveText('200%')
  await page.reload()
  await expect(button(page, 'Exit focus mode')).toBeVisible()
  await expect(page.locator('.rotateHint')).toHaveCount(0)
  await expect(page.locator('output')).toHaveText('200%')
  await page.close()
})

test('emulator enforces per-size score bounds and profile ownership', async ({ request }) => {
  test.skip(process.env.NEXT_PUBLIC_FIREBASE_EMULATORS !== '1', 'Requires local emulators')
  const signup = await request.post(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-pieceful',
    { data: { returnSecureToken: true } },
  )
  expect(signup.ok()).toBe(true)
  const { localId, idToken } = await signup.json()
  const base = 'http://127.0.0.1:9000/'
  const suffix = '.json?ns=demo-pieceful-default-rtdb&auth=' + idToken
  try {
    expect((await request.get(base + 'players/other-test-player' + suffix)).status()).toBe(401)
    for (const size of [50, 100, 200, 500, 1000]) {
      const path = base + 'boards/all-coast-' + size + '-easy/' + localId
      const put = (score: number) => request.put(path + suffix, { data: { ms: 123000, score } })
      expect((await put(20 * size - 2)).status()).toBe(401)
      expect((await put(20 * size - 3)).ok()).toBe(true)
      await request.delete(path + suffix)
    }
  } finally {
    await request.post(
      'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:delete?key=demo-pieceful',
      { data: { idToken } },
    )
  }
})
