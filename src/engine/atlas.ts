import { CanvasSource, Rectangle, Texture } from 'pixi.js'
import { WIDTH, HEIGHT, type Cut, type Piece } from './puzzle'

function pathFor(piece: Piece) {
  const path = new Path2D()
  let x = 0,
    y = 0
  path.moveTo(0, 0)
  for (const side of piece.sides) {
    for (let i = 1; i + 2 < side.length; i += 3) {
      const [a, b] = side[i],
        [c, d] = side[i + 1],
        [e, f] = side[i + 2]
      path.bezierCurveTo(x + a, y + b, x + c, y + d, x + e, y + f)
    }
    const [dx, dy] = side[side.length - 1]
    x += dx
    y += dy
    if (side.length === 2) path.lineTo(x, y)
  }
  path.closePath()
  return path
}

// Bake bevels and contact shadows once. All loose sprites share a texture.
export function bake(layout: Cut, image: HTMLImageElement) {
  const { w, h, cols, rows } = layout
  const unit = Math.min(w, h)
  const pad = Math.ceil(unit * 0.36)
  const sx = Math.ceil(w + 2 * pad),
    sy = Math.ceil(h + 2 * pad)
  const canvas = document.createElement('canvas')
  canvas.width = cols * sx
  canvas.height = rows * sy
  const ctx = canvas.getContext('2d')!
  const source = new CanvasSource({ resource: canvas, autoGenerateMipmaps: true })
  const pieces = layout.pieces.map((piece) => {
    const path = pathFor(piece)
    const x = (piece.id % cols) * sx,
      y = Math.floor(piece.id / cols) * sy
    ctx.save()
    ctx.translate(x + pad, y + pad)
    ctx.save()
    ctx.translate(0, unit * 0.027)
    ctx.fillStyle = '#744526'
    ctx.shadowBlur = unit * 0.049
    ctx.shadowOffsetX = unit * 0.017
    ctx.shadowOffsetY = unit * 0.032
    ctx.shadowColor = 'rgba(48,26,5,.72)'
    ctx.fill(path)
    ctx.restore()
    ctx.clip(path)
    ctx.drawImage(image, -piece.x, -piece.y)
    ctx.lineWidth = unit * 0.032
    ctx.strokeStyle = 'rgba(65,35,10,.44)'
    ctx.stroke(path)
    ctx.translate(unit * 0.006, unit * 0.012)
    ctx.lineWidth = unit * 0.017
    ctx.strokeStyle = 'rgba(255,255,241,.8)'
    ctx.stroke(path)
    ctx.restore()
    const texture = new Texture({ source, frame: new Rectangle(x, y, sx, sy) })
    return { texture, path }
  })
  return { pieces, pad, source, ctx }
}

export function board() {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH + 80
  canvas.height = HEIGHT + 80
  const ctx = canvas.getContext('2d')!
  ctx.translate(40, 40)
  const w = WIDTH,
    h = HEIGHT
  function rect(pad: number, color: string) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(-pad, -pad, w + pad * 2, h + pad * 2, pad + 2)
    ctx.fill()
  }
  ctx.save()
  ctx.shadowOffsetY = 8
  ctx.shadowBlur = 21
  ctx.shadowColor = '#51290577'
  rect(15, '#986d48')
  ctx.restore()
  ctx.translate(0, -4)
  rect(15, '#fff7e2')
  rect(12, '#ead9b8')
  ctx.translate(0, 4)
  rect(4, '#947c60')
  rect(0, '#ede3cd')
  const light = ctx.createLinearGradient(0, 0, w, h)
  light.addColorStop(0, '#fff9eb80')
  light.addColorStop(1, '#bc9c6e30')
  ctx.fillStyle = light
  ctx.fill()
  ctx.clip()
  ctx.shadowBlur = 16
  ctx.shadowOffsetY = 4
  ctx.shadowColor = '#3b2308aa'
  ctx.lineWidth = 30
  ctx.strokeRect(-15, -15, w + 30, h + 30)
  return Texture.from(canvas)
}

// Reuse the hit-test paths so even the smallest recess matches its piece.
export function footprint(layout: Cut, atlas: ReturnType<typeof bake>) {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')!
  const seams = new Path2D()
  for (const { id, x, y } of layout.pieces) {
    seams.addPath(atlas.pieces[id].path, new DOMMatrix().translate(x, y))
  }
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(1.8, Math.min(layout.w, layout.h) * 0.02)
  ctx.save()
  ctx.translate(0, ctx.lineWidth * 0.76)
  ctx.strokeStyle = '#fffdf1b0'
  ctx.stroke(seams)
  ctx.restore()
  ctx.strokeStyle = '#806644bf'
  ctx.stroke(seams)
  return new Texture({ source: new CanvasSource({ resource: canvas, autoGenerateMipmaps: true }) })
}
