import { Application, Container, Sprite } from 'pixi.js'
import gsap from 'gsap'
import { bake, board } from './atlas'
import { fit, scatter } from './layout'
import { cut, HEIGHT, Puzzle, WIDTH, type Group, type Size } from './puzzle'

type Point = { x: number; y: number }
type Options = {
  seed: number
  size: Size
  onZoom: (value: number) => void
  onPlaced: (value: number) => void
}

export async function start(host: HTMLElement, options: Options, signal: AbortSignal) {
  const image = new Image()
  image.src = '/coast.webp'
  await image.decode()
  if (signal.aborted) return
  const app = new Application()
  await app.init({
    preference: 'webgl',
    backgroundAlpha: 0,
    resolution: Math.min(devicePixelRatio, 2),
    autoDensity: true,
    autoStart: false,
    eventMode: 'none',
    antialias: false,
    width: host.clientWidth,
    height: host.clientHeight,
  })
  if (signal.aborted) {
    app.destroy(true)
    return
  }
  const { canvas, stage } = app
  canvas.setAttribute('aria-label', 'Amalfi Coast puzzle table')
  host.append(canvas)
  const { size, seed, onZoom, onPlaced } = options
  const layout = cut(size, seed)
  const puzzle = new Puzzle(
    layout,
    scatter(layout, seed ^ 751, host.clientWidth, host.clientHeight),
  )
  const { w, h, pieces } = layout
  const atlas = bake(layout, image)
  const frame = stage.addChild(new Sprite(board(image)))
  frame.position.set(-40, -40)
  const fixed = stage.addChild(new Container())
  const loose = stage.addChild(new Container<Sprite>())
  const sprites = pieces.map(({ id, x, y }) => {
    const sprite = loose.addChild(new Sprite(atlas.pieces[id].texture))
    sprite.label = String(id)
    sprite.pivot.set(atlas.pad, atlas.pad)
    sprite.position.set(x + puzzle.groups[id].x, y + puzzle.groups[id].y)
    return sprite
  })
  let base = fit(host.clientWidth, host.clientHeight)
  const camera = { x: WIDTH / 2, y: HEIGHT / 2, zoom: 1 }
  let raf = 0
  let focus: Point | undefined
  let lastFrame = 0
  function draw() {
    raf = 0
    if (focus) {
      const now = performance.now()
      const ratio = motion ? Math.exp(-Math.min(32, now - lastFrame) / 56) : 0
      lastFrame = now
      const next = zoomTarget + (camera.zoom - zoomTarget) * ratio
      const center = world(focus)
      const z = Math.abs(next - zoomTarget) < 0.0005 ? zoomTarget : next
      camera.x = center.x + ((camera.x - center.x) * camera.zoom) / z
      camera.y = center.y + ((camera.y - center.y) * camera.zoom) / z
      camera.zoom = z
      onZoom(Math.round(z * 100))
      if (z === zoomTarget) focus = undefined
      else invalidate()
    }
    const scale = base * camera.zoom
    stage.scale.set(scale)
    stage.pivot.set(camera.x, camera.y)
    stage.position.set(app.screen.width / 2, app.screen.height / 2)
    const left = camera.x - app.screen.width / (2 * scale),
      top = camera.y - app.screen.height / (2 * scale)
    const right = 2 * camera.x - left,
      bottom = 2 * camera.y - top
    for (const s of sprites) {
      s.visible =
        s.x + 1.6 * w > left &&
        s.x - 0.6 * w < right &&
        s.y + 1.6 * h > top &&
        s.y - 0.6 * h < bottom
    }
    app.render()
  }
  function invalidate() {
    if (!raf) raf = requestAnimationFrame(draw)
  }
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches
  const speed = motion ? 0.22 : 0
  function world(p: Point) {
    return {
      x: camera.x + (p.x - app.screen.width / 2) / (base * camera.zoom),
      y: camera.y + (p.y - app.screen.height / 2) / (base * camera.zoom),
    }
  }
  function hit(p: Point) {
    for (let i = loose.children.length - 1; i >= 0; i--) {
      const s = loose.children[i]
      const dx = p.x - s.x,
        dy = p.y - s.y
      if (dx < -atlas.pad || dy < -atlas.pad || dx > w + atlas.pad || dy > h + atlas.pad) continue
      const id = Number(s.label)
      if (atlas.ctx.isPointInPath(atlas.pieces[id].path, dx, dy)) return puzzle.groups[id]
    }
  }
  let held: Group | undefined
  const anchor = { x: 0, y: 0 }
  const lift = { amount: 0 }
  const shadow = stage.addChild(new Container())
  const picked = stage.addChild(new Container())
  shadow.tint = 0x321d09
  function silhouette(parent: Container, id: number) {
    const copy = parent.addChild(new Sprite(sprites[id].texture))
    copy.pivot.set(atlas.pad, atlas.pad)
    return copy
  }
  function moveGroup(group: Group, amount = 0) {
    shadow.position.set(group.x, group.y + 2 / base / camera.zoom)
    shadow.alpha = amount * 0.27
    const factor = 1 + amount * 0.035
    for (const id of group.ids) {
      const sprite = sprites[id]
      sprite.scale.set(factor)
      sprite.x = group.x + anchor.x + (pieces[id].x - anchor.x) * factor
      sprite.y =
        group.y +
        anchor.y +
        (pieces[id].y - anchor.y) * factor -
        (amount * 5) / base / Math.max(1, camera.zoom)
    }
    invalidate()
  }
  function grab(group: Group, p: Point) {
    held = group
    anchor.x = p.x - group.x
    anchor.y = p.y - group.y
    for (const id of group.ids) {
      silhouette(shadow, id).position.set(pieces[id].x, pieces[id].y)
      picked.addChild(sprites[id])
    }
    moveGroup(group)
    canvas.style.cursor = 'grabbing'
    gsap.to(lift, {
      amount: 1,
      duration: speed * 0.5,
      onUpdate: () => moveGroup(group, lift.amount),
    })
  }
  function release() {
    if (!held) return
    const moving = held
    held = undefined
    gsap.killTweensOf(lift)
    lift.amount = 0
    const target = puzzle.drop(moving)
    for (const copy of shadow.removeChildren()) copy.destroy()
    moveGroup({ ...target, ids: moving.ids })
    for (const id of moving.ids) {
      ;(target === puzzle.fixed ? fixed : loose).addChild(sprites[id])
    }
    if (target === puzzle.fixed) {
      onPlaced(target.ids.length)
    }
    if (target !== moving && motion) {
      const glow = stage.addChild(new Container())
      glow.blendMode = 'add'
      for (const id of moving.ids) {
        silhouette(glow, id).position.copyFrom(sprites[id].position)
      }
      gsap.fromTo(
        glow,
        { alpha: 0.36 },
        {
          alpha: 0,
          duration: 0.32,
          onUpdate: invalidate,
          onComplete: () => {
            glow.destroy({ children: true })
            invalidate()
          },
        },
      )
    }
  }

  let zoomTarget = 1
  function stop() {
    focus = undefined
    gsap.killTweensOf(camera)
    zoomTarget = camera.zoom
  }
  function updateCamera() {
    onZoom(Math.round(camera.zoom * 100))
    invalidate()
  }
  function clampZoom(z: number) {
    return Math.min(10, Math.max(0.35, z))
  }
  function zoom(factor: number, p: Point = { x: app.screen.width / 2, y: app.screen.height / 2 }) {
    if (pointers.size) return
    gsap.killTweensOf(camera)
    zoomTarget = clampZoom(zoomTarget * factor)
    focus = p
    invalidate()
  }
  function reset() {
    stop()
    let minX = 0,
      minY = 0,
      maxX = WIDTH,
      maxY = HEIGHT
    for (const s of sprites) {
      minX = Math.min(minX, s.x - atlas.pad)
      minY = Math.min(minY, s.y - atlas.pad)
      maxX = Math.max(maxX, s.x + w + atlas.pad)
      maxY = Math.max(maxY, s.y + h + atlas.pad)
    }
    const extentX = Math.max(WIDTH / 2 - minX, maxX - WIDTH / 2)
    const extentY = Math.max(HEIGHT / 2 - minY, maxY - HEIGHT / 2)
    zoomTarget = Math.min(
      1,
      app.screen.width / (2 * extentX) / base,
      app.screen.height / (2 * extentY) / base,
    )
    if (zoomTarget > 0.95) zoomTarget = 1
    gsap.to(camera, {
      x: WIDTH / 2,
      y: HEIGHT / 2,
      zoom: zoomTarget,
      duration: speed,
      onUpdate: updateCamera,
    })
  }
  const pointers = new Map<number, Point>()
  let velocity = { x: 0, y: 0 },
    lastMove = 0
  let tap: Point | undefined,
    lastTap: Point | undefined,
    lastTime = 0
  function pinch() {
    const [a, b] = pointers.values()
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    }
  }
  function point(e: MouseEvent) {
    return { x: e.clientX, y: e.clientY }
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || pointers.size >= 2) return
      stop()
      canvas.setPointerCapture(e.pointerId)
      const p = point(e)
      pointers.set(e.pointerId, p)
      velocity = { x: 0, y: 0 }
      lastMove = e.timeStamp
      if (pointers.size === 2) {
        tap = undefined
        release()
        return
      }
      const pos = world(p)
      const group = hit(pos)
      tap = group ? undefined : p
      if (group) grab(group, pos)
      else canvas.style.cursor = 'grabbing'
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      const p = point(e)
      const prev = pointers.get(e.pointerId)
      if (!prev) {
        if (!pointers.size) canvas.style.cursor = hit(world(p)) ? 'grab' : 'move'
        return
      }
      if (pointers.size === 2) {
        const old = pinch(),
          origin = world(old)
        pointers.set(e.pointerId, p)
        const next = pinch()
        camera.zoom = zoomTarget = clampZoom((camera.zoom * next.d) / old.d)
        const now = world(next)
        camera.x += origin.x - now.x
        camera.y += origin.y - now.y
        updateCamera()
        return
      }
      pointers.set(e.pointerId, p)
      if (tap && Math.hypot(p.x - tap.x, p.y - tap.y) > 6) tap = undefined
      const pos = world(p)
      if (held) {
        held.x = pos.x - anchor.x
        held.y = pos.y - anchor.y
        moveGroup(held, lift.amount)
      } else {
        const dx = (prev.x - p.x) / base / camera.zoom,
          dy = (prev.y - p.y) / base / camera.zoom
        camera.x += dx
        camera.y += dy
        const dt = Math.max(8, e.timeStamp - lastMove)
        velocity = { x: dx / dt, y: dy / dt }
        lastMove = e.timeStamp
        invalidate()
      }
    },
    { signal },
  )
  function up(e: PointerEvent) {
    if (!pointers.delete(e.pointerId) || pointers.size) return
    if (held) release()
    else if (tap && e.type === 'pointerup') {
      if (
        lastTap &&
        e.timeStamp - lastTime < 330 &&
        Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 32
      ) {
        if (camera.zoom > 1.5) reset()
        else zoom(2, tap)
        lastTap = undefined
      } else {
        lastTap = tap
        lastTime = e.timeStamp
      }
    } else if (motion && e.type === 'pointerup' && e.timeStamp - lastMove < 60) {
      gsap.to(camera, {
        x: camera.x + velocity.x * 85,
        y: camera.y + velocity.y * 85,
        duration: 0.32,
        ease: 'power3.out',
        onUpdate: invalidate,
      })
    }
    canvas.style.cursor = 'grab'
  }
  canvas.addEventListener('pointerup', up, { signal })
  canvas.addEventListener('pointercancel', up, { signal })
  canvas.addEventListener('lostpointercapture', up, { signal })
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom(
        Math.exp(
          -Math.sign(e.deltaY) * Math.min(0.3, Math.abs(e.deltaY) * (e.deltaMode ? 0.05 : 0.002)),
        ),
        point(e),
      )
    },
    { passive: false, signal },
  )
  const observer = new ResizeObserver(() => {
    if (host.clientWidth === app.screen.width && host.clientHeight === app.screen.height) return
    app.renderer.resize(host.clientWidth, host.clientHeight)
    base = fit(host.clientWidth, host.clientHeight)
    reset()
    invalidate()
  })
  observer.observe(host)
  signal.addEventListener(
    'abort',
    () => {
      observer.disconnect()
      gsap.killTweensOf([camera, lift, ...stage.children])
      cancelAnimationFrame(raf)
      const frameSource = frame.texture.source
      app.destroy(true, { children: true, texture: true })
      frameSource.destroy()
      atlas.source.destroy()
    },
    { once: true },
  )
  draw()
  return { zoom, reset }
}
