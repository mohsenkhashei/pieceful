import { type Cut, WIDTH, HEIGHT, random } from './puzzle'

export function fit(width: number, height: number) {
  const portrait = height > width * 1.18
  const boardWidth = portrait ? (width < 370 ? 0.68 : 0.76) : 0.51
  return Math.min(
    (width * boardWidth) / WIDTH,
    (height * (portrait ? 0.37 : height < 430 ? 0.51 : 0.59)) / HEIGHT,
  )
}

// Scale the frame and its surrounding loose pieces together on short screens.
export function tableView(width: number, height: number, top: number, toolbar: number) {
  const half = (height - top) / 2
  const scale = fit(width, height - top)
  const room = Math.max(50, toolbar - top - 10)
  const ratio = Math.min(1, room / (half + (HEIGHT * scale) / 2))
  return { base: scale * ratio, centerY: top + half * ratio }
}

// Best of several random positions keeps the pour irregular but leaves pieces accessible.
export function scatter(layout: Cut, seed: number, width: number, height: number) {
  const rand = random(seed)
  const scale = fit(width, height)
  const fw = WIDTH * scale,
    fh = HEIGHT * scale
  const pw = layout.w * scale,
    ph = layout.h * scale
  const small = width < 700 || height < 540
  const margin = small ? 8 : 16
  const stacked = width <= 880 && !(height < 540 && width >= 480)
  const bar = stacked ? 110 : width <= 1100 || height < 540 ? 230 : 340
  const many = layout.pieces.length === 1000
  const rightSpace = (small ? 80 : 198) + (many ? 23 : 0)
  const cells = new Map<number, number[][]>()
  return layout.pieces.map((piece) => {
    let x = 0,
      y = 0,
      best = -1
    for (let t = 0; t < (layout.pieces.length >= 500 ? 12 : 100); t++) {
      const u = margin + pw * 0.6 + rand() * (width - margin * 2 - pw * 1.2)
      const v = margin + ph * 0.6 + rand() * (height - margin * 2 - ph * 1.2)
      const dx = Math.abs(u - width / 2),
        dy = Math.abs(v - height / 2)
      if (dx < fw / 2 + pw * 0.64 + 7 && dy < fh / 2 + ph * 0.64 + 7) continue
      if (
        (height - v < (small ? 70 : 102) + ph * 0.5 && width - u < rightSpace + pw * 0.5) ||
        (height - v < (small ? 70 : 102) + (stacked ? 60 : 0) + ph * 0.5 && dx < bar + pw * 0.5)
      )
        continue
      if (u < (small ? 89 : 205) + pw * 0.5 && height - v < (small ? 82 : 176) + ph * 0.5) continue
      const a = u / pw,
        b = v / ph
      let gap = 2
      for (let i = Math.floor(a) - 1; i <= Math.floor(a) + 1; i++) {
        for (let j = Math.floor(b) - 1; j <= Math.floor(b) + 1; j++) {
          const points = cells.get(i * 65536 + j)
          if (points)
            for (const [cx, cy] of points) {
              gap = Math.min(gap, Math.max(Math.abs(cx - a), Math.abs(cy - b)))
            }
        }
      }
      if (gap > best) {
        x = u
        y = v
        best = gap
      }
      if (best > 1.34) break
    }
    if (best === -1) {
      x = margin + pw * 0.6
      y = height / 2
    }
    const key = Math.floor(x / pw) * 65536 + Math.floor(y / ph)
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key)!.push([x / pw, y / ph])
    return {
      x: (x - width / 2) / scale + WIDTH / 2 - piece.x - layout.w / 2,
      y: (y - height / 2) / scale + HEIGHT / 2 - piece.y - layout.h / 2,
    }
  })
}
