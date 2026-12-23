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
  await button(page, 'Havana Red').click()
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
  await expect(next.getByLabel('Havana Red puzzle table')).toBeVisible()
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
