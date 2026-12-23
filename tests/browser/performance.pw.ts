import { expect, test } from '@playwright/test'

for (const [width, height, dpr] of [
  [1440, 900, 1],
  [390, 844, 2],
]) {
  test(`1000 pieces at ${width}x${height} @${dpr}x`, async ({ browser }) => {
    test.setTimeout(60000)
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr })
    await page.goto('http://localhost:3100')
    await page.getByRole('button', { name: 'Fern Falls' }).click()
    await page.getByRole('button', { name: '1,000' }).click()
    await page.getByRole('button', { name: 'Challenge' }).click()
    await page.getByRole('button', { name: 'Start puzzle' }).click()
    await expect(page.locator('.progress')).toContainText('1,000')
    await expect(page.locator('.table canvas')).toBeVisible()
    await page.waitForTimeout(700)
    await page.screenshot({ path: `test-results/1000-${width}.png` })
    const canvas = page.locator('.table canvas')
    const renderer = await canvas.evaluate((c) => {
      const gl = (c as HTMLCanvasElement).getContext('webgl2')!
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL)
    })
    console.log(renderer)
    for (const action of ['drag', 'pan', 'zoom']) {
      const start = await canvas.evaluate((c, action) => {
        const w = innerWidth,
          h = innerHeight
        if (action !== 'drag') return { x: w / 2, y: h / 2 }
        for (let y = c.getBoundingClientRect().top + 25; y < h - 120; y += 6)
          for (let x = 28; x < w - 28; x += 6) {
            c.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y }))
            if ((c as HTMLCanvasElement).style.cursor === 'grab') return { x, y }
          }
        throw Error('No piece found')
      }, action)
      await page.mouse.move(start.x, start.y)
      if (action !== 'zoom') await page.mouse.down()
      const result = await canvas.evaluate(
        async (c, { action, start }) => {
          const gl = (c as HTMLCanvasElement).getContext('webgl2')!
          const draw = gl.drawElements.bind(gl)
          // Count only animation frames with actual WebGL submissions.
          let submitted = false
          gl.drawElements = (...args) => {
            submitted = true
            draw(...args)
          }
          const frames: number[] = []
          const begin = performance.now()
          await new Promise<void>((resolve) => {
            function step(now: number) {
              const t = now - begin
              if (submitted && t > 500) frames.push(now)
              submitted = false
              if (t > 5500) return resolve()
              const a = (t * Math.PI) / 1250
              if (action === 'zoom')
                c.dispatchEvent(
                  new WheelEvent('wheel', {
                    clientX: start.x,
                    clientY: start.y,
                    deltaY: -Math.sin(a) * 9,
                  }),
                )
              else
                c.dispatchEvent(
                  new PointerEvent('pointermove', {
                    pointerId: 1,
                    buttons: 1,
                    clientX: start.x + innerWidth * 0.13 * (1 - Math.cos(a)),
                    clientY: start.y + innerHeight * 0.09 * Math.sin(a),
                  }),
                )
              requestAnimationFrame(step)
            }
            requestAnimationFrame(step)
          })
          gl.drawElements = draw
          const times = frames
            .slice(1)
            .map((t, i) => t - frames[i])
            .sort((a, b) => a - b)
          return {
            fps: ((times.length * 1000) / (frames.at(-1)! - frames[0])).toFixed(1),
            p95ms: times[Math.floor(times.length * 0.95)]?.toFixed(1),
            over25ms: times.filter((t) => t > 25).length,
            frames: frames.length,
          }
        },
        { action, start },
      )
      console.log(action, result)
      expect(+result.fps).toBeGreaterThan(55)
      if (action !== 'zoom') await page.mouse.up()
      await page.getByLabel('Fit table').click()
      await page.waitForTimeout(400)
    }
    await page.close()
  })
}
