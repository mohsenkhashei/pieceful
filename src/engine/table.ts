import { Application, Container, Graphics, Sprite } from 'pixi.js'
import gsap from 'gsap'
import { bake, board, footprint } from './atlas'
import { celebrate } from './finish'
import type { Session, Result, SessionState } from './session'
import { fit, scatter, tableView } from './layout'
import {
  cut,
  HEIGHT,
  Puzzle,
  WIDTH,
  rotate,
  turnAround,
  EDGES,
  type Point,
  type Group,
  type Size,
  type PuzzleState,
} from './puzzle'

import { createRack, type TrayState } from './trays'
import type { Action } from './actions'

import { connect, type Presence } from './connection'
import type { Grip, Position, Room } from './together'

export type TableState = {
  sequence?: number
  puzzle: PuzzleState
  order: number[]
  camera: Point & { zoom: number }
  active?: string
  page: number
  outline: boolean
  session: SessionState
}

type Options = {
  phone: boolean
  room?: Room
  onPresence: (status: Presence) => void
  onNotice: (message: string) => void
  pour?: { width: number; height: number }
  onAction: (sequence: number, action: Action, placed: number) => void
  saved?: TableState
  onSave: (state: TableState, edited: boolean, closing: boolean) => void
  picture: { src: string; title: string }
  session: Session
  hard: boolean
  dock: HTMLElement
  toolbar: HTMLElement
  onTrays: (trays: TrayState) => void
  seed: number
  size: Size
  onZoom: (value: number) => void
  onSnap: (finished: boolean) => void
  onFinish: (result: Result) => void
  onPlaced: (value: number) => void
}

export async function start(host: HTMLElement, options: Options, signal: AbortSignal) {
  const image = new Image()
  image.src = options.picture.src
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
  const { canvas } = app
  const stage = app.stage.addChild(new Container())
  canvas.setAttribute('aria-label', options.picture.title + ' puzzle table')
  host.append(canvas)
  const { size, seed, onZoom, onPlaced } = options
  const layout = cut(size, seed)
  const { session, saved } = options
  let started = !!saved?.session.elapsed
  let clearFinish: (() => void) | undefined
  const puzzle = new Puzzle(
    layout,
    saved
      ? layout.pieces
      : scatter(
          layout,
          seed ^ 751,
          options.pour?.width ?? host.clientWidth,
          options.pour?.height ?? host.clientHeight,
        ),
    options.hard && !saved ? seed ^ 204 : undefined,
  )
  if (saved) puzzle.restore(saved.puzzle)
  let sequence = saved?.sequence ?? 0
  function record(action: Action) {
    if (!options.room) options.onAction(++sequence, action, puzzle.fixed.ids.length)
  }
  const { w, h, pieces } = layout
  const atlas = bake(layout, image)
  const frame = stage.addChild(new Sprite(board()))
  frame.position.set(-40, -40)
  const outline = stage.addChild(new Sprite(footprint(layout, atlas)))
  const fixed = stage.addChild(new Container<Sprite>())
  const loose = stage.addChild(new Container<Sprite>())
  const sprites = pieces.map(({ id }) => {
    const sprite = loose.addChild(new Sprite(atlas.pieces[id].texture))
    sprite.label = String(id)
    sprite.pivot.set(atlas.pad + w / 2, atlas.pad + h / 2)
    return sprite
  })
  const { toolbar } = options
  const rack = createRack(puzzle, app.stage, sprites, options.dock, host, (state) => {
    options.onTrays(state)
    if (host.clientWidth !== app.screen.width || host.clientHeight !== app.screen.height) {
      stop()
      app.renderer.resize(host.clientWidth, host.clientHeight)
    }
    const view = tableView(
      app.screen.width,
      app.screen.height,
      state.active ? options.dock.offsetHeight : 0,
      toolbar.offsetHeight ? toolbar.offsetTop - host.offsetTop : app.screen.height,
    )
    // On an upright phone, fit the loose pieces on both sides of the frame.
    base = options.phone ? Math.min(view.base, (app.screen.width * 0.5) / WIDTH) : view.base
    centerY = view.centerY
  })
  const carry = app.stage.addChild(new Container())
  let base = fit(host.clientWidth, host.clientHeight),
    centerY = host.clientHeight / 2
  const camera = saved ? { ...saved.camera } : { x: WIDTH / 2, y: HEIGHT / 2, zoom: 1 }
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
    peerDot?.scale.set(1 / (base * camera.zoom))
    if (previous.x !== camera.x || previous.y !== camera.y || previous.zoom !== camera.zoom) {
      Object.assign(previous, camera)
      clearTimeout(settled)
      settled = window.setTimeout(() => save(), 180)
    }
    const scale = base * camera.zoom
    stage.scale.set(scale)
    stage.pivot.set(camera.x, camera.y)
    stage.position.set(app.screen.width / 2, centerY)
    carry.scale.copyFrom(stage.scale)
    carry.pivot.copyFrom(stage.pivot)
    carry.position.copyFrom(stage.position)
    const left = camera.x - app.screen.width / (2 * scale),
      top = camera.y - centerY / scale
    const right = 2 * camera.x - left,
      bottom = top + app.screen.height / scale
    const radius = Math.max(w, h)
    for (const s of sprites) {
      if (s.parent === rack.storage) continue
      s.visible =
        s.x + radius > left && s.x - radius < right && s.y + radius > top && s.y - radius < bottom
    }
    app.render()
  }
  function invalidate() {
    if (!raf) raf = requestAnimationFrame(draw)
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let motion = !reduced.matches
  reduced.addEventListener(
    'change',
    () => {
      motion = !reduced.matches
    },
    { signal },
  )
  function world(p: Point) {
    return {
      x: camera.x + (p.x - app.screen.width / 2) / (base * camera.zoom),
      y: camera.y + (p.y - centerY) / (base * camera.zoom),
    }
  }
  function hit(p: Point) {
    if (rack.contains(p)) return rack.hit(p)?.ids[0]
    const pos = world(p)
    const radius = Math.max(w, h)
    for (const layer of [loose, fixed])
      for (let i = layer.children.length - 1; i >= 0; i--) {
        const s = layer.children[i]
        const x = pos.x - s.x,
          y = pos.y - s.y
        if (Math.abs(x) > radius || Math.abs(y) > radius) continue
        const id = Number(s.label)
        const local = rotate({ x, y }, -puzzle.groups[id].turn)
        if (atlas.ctx.isPointInPath(atlas.pieces[id].path, local.x + w / 2, local.y + h / 2))
          return id
      }
  }
  function place(id: number) {
    const g = puzzle.groups[id],
      s = sprites[id]
    if (g.tray) gsap.killTweensOf(s)
    const parent = g.tray ? rack.storage : g === puzzle.fixed ? fixed : loose
    parent.addChild(s)
    s.scale.set(1)
    s.angle = g.turn * 90
    const c = center(id)
    s.position.set(c.x, c.y)
  }
  function center(id: number) {
    const g = puzzle.groups[id]
    const delta = rotate({ x: pieces[id].x + w / 2, y: pieces[id].y + h / 2 }, g.turn)
    return { x: g.x + delta.x, y: g.y + delta.y }
  }
  function tray(name?: string, collect = false) {
    if (pointers.size) return
    if (live && (collect || (name && !puzzle.trays.includes(name)))) {
      if (!live.canEdit()) return options.onNotice('Please wait for the table to sync.')
      live.sort(name ?? EDGES, collect)
    }
    if (
      collect &&
      (!puzzle.trays.includes(EDGES) ||
        pieces.some(
          ({ id, neighbors }) =>
            neighbors.length < 4 &&
            puzzle.groups[id] !== puzzle.fixed &&
            puzzle.groups[id].tray !== EDGES,
        ))
    ) {
      puzzle.collectEdges()
      record({ kind: 'edges' })
      name = EDGES
      // Sort by the pile they came from, never by their answer in the picture.
      const edges = [...new Set(puzzle.groups)].filter((g) => g.tray === EDGES)
      edges.sort((a, b) => sprites[a.ids[0]].x - sprites[b.ids[0]].x)
      for (const g of edges) for (const id of g.ids) place(id)
    } else if (name && !puzzle.trays.includes(name)) {
      puzzle.trays.push(name)
    }
    rack.show(name)
    save()
    invalidate()
  }
  let held: Group | undefined
  let sourceGroup: Group
  let pending: number | undefined
  let pressedAt = 0
  let pickedId = 0,
    slot = -1
  let anchor = { x: 0, y: 0 }
  const lift = { amount: 0 }
  const shadow = carry.addChild(new Container())
  const picked = carry.addChild(new Container())
  shadow.tint = 0x321d09
  function silhouette(parent: Container, id: number) {
    const s = parent.addChild(new Sprite(sprites[id].texture))
    s.pivot.copyFrom(sprites[id].pivot)
    s.angle = sprites[id].angle
    return s
  }
  function moveGroup(group: Group) {
    live?.drag(group)
    shadow.alpha = lift.amount * 0.27
    const pivot = center(pickedId)
    if (marker) {
      marker.position.set(pivot.x, pivot.y)
      marker.scale.set(1 / (base * camera.zoom))
    }
    const factor = 1 + lift.amount * 0.035
    group.ids.forEach((id, i) => {
      const c = center(id),
        s = sprites[id],
        copy = shadow.children[i]
      copy.position.set(c.x, c.y + 2 / base / camera.zoom)
      copy.angle = s.angle = group.turn * 90
      s.scale.set(factor)
      s.x = pivot.x + (c.x - pivot.x) * factor
      s.y = pivot.y + (c.y - pivot.y) * factor - (lift.amount * 5) / base / Math.max(1, camera.zoom)
    })
    invalidate()
  }
  function grab(id: number, p: Point, separate = false) {
    if (live && !live.canEdit()) return options.onNotice('Please wait for the table to sync.')
    if (
      remote &&
      performance.now() - peerSeen < 15000 &&
      (remote.piece === id ||
        (puzzle.groups[id] !== puzzle.fixed && puzzle.groups[id] === puzzle.groups[remote.piece]))
    ) {
      options.onNotice('Your friend is holding that piece.')
      return
    }
    started = true
    session.resume(performance.now())
    const wasPlaced = puzzle.groups[id] === puzzle.fixed
    sourceGroup = wasPlaced ? puzzle.fixed : { ...puzzle.groups[id] }
    const g = puzzle.lift(id, separate)
    if (wasPlaced) {
      clearFinish?.()
      clearFinish = undefined
      onPlaced(puzzle.fixed.ids.length)
    }
    host.dataset.dragging = 'true'
    held = g
    pickedId = id
    slot = g.tray ? Math.min(...g.ids.map((i) => rack.storage.getChildIndex(sprites[i]))) : -1
    if (g.tray) {
      const c = center(id)
      g.x += p.x - c.x
      g.y += p.y - c.y
      g.tray = undefined
    }
    live?.grab(id, separate, g)
    if (marker) marker.visible = true
    anchor = { x: p.x - g.x, y: p.y - g.y }
    for (const member of g.ids) {
      gsap.killTweensOf(sprites[member])
      silhouette(shadow, member)
      picked.addChild(sprites[member])
    }
    moveGroup(g)
    canvas.style.cursor = 'grabbing'
    gsap.to(lift, { amount: 1, duration: motion ? 0.11 : 0, onUpdate: () => moveGroup(g) })
  }
  function release(p: Point, turns = 0, cancel = false) {
    if (!held) return
    if (marker) marker.visible = false
    const moving = held
    held = undefined
    delete host.dataset.dragging
    const lifted = lift.amount > 0
    gsap.killTweensOf(lift)
    lift.amount = 0
    for (const copy of shadow.removeChildren()) copy.destroy()
    if (cancel) {
      if (sourceGroup === puzzle.fixed) {
        puzzle.fixed.ids.push(pickedId)
        puzzle.groups[pickedId] = puzzle.fixed
        onPlaced(puzzle.fixed.ids.length)
      } else {
        for (const id of sourceGroup.ids) puzzle.groups[id] = sourceGroup
      }
    } else {
      if (turns) turnAround(moving, center(pickedId), turns)
      if (rack.contains(p)) moving.tray = rack.active
    }
    const target = cancel
      ? puzzle.groups[pickedId]
      : puzzle.drop(moving, remote && puzzle.groups[remote.piece])
    if (!cancel && (!tap || turns || target !== moving)) {
      session.move(puzzle.fixed.ids.length)
      record({
        kind: 'drop',
        piece: pickedId,
        separate: sourceGroup.ids.length > moving.ids.length,
        x: moving.x,
        y: moving.y,
        turn: moving.turn,
        tray: !!moving.tray,
      })
    }
    for (const id of moving.ids) {
      const sprite = sprites[id]
      const from = { x: sprite.x, y: sprite.y }
      place(id)
      if (motion && !cancel && !target.tray && (lifted || turns)) {
        gsap.from(sprite, {
          ...from,
          angle: sprite.angle - turns * 90,
          duration: turns ? 0.16 : 0.12,
          ease: 'power2.out',
          onUpdate: invalidate,
        })
      }
    }
    if (target.tray && slot >= 0) {
      moving.ids.forEach((id, i) => rack.storage.setChildIndex(sprites[id], slot + i))
    }
    if (target.tray && slot < 0) rack.show(target.tray, Infinity)
    else if (rack.active) rack.refresh()
    if (target === puzzle.fixed) onPlaced(target.ids.length)
    invalidate()
    live?.release(cancel ? undefined : moving)
    if (cancel) return
    if (target !== moving) {
      const finished = puzzle.fixed.ids.length === size
      if (!live || !finished) options.onSnap(finished)
      if (finished && !live) {
        const result = session.finish(size, performance.now())
        rack.show()
        reset()
        save()
        clearFinish = celebrate(stage, image, motion, invalidate, () => options.onFinish(result))
        return
      }
    }
    save()
    if (target !== moving && motion) {
      const glow = stage.addChild(new Container())
      glow.blendMode = 'add'
      for (const id of moving.ids) {
        const piece = silhouette(glow, id)
        piece.position.copyFrom(center(id))
        piece.angle = target.turn * 90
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

  let zoomTarget = camera.zoom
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
  function zoom(factor: number, p: Point = { x: app.screen.width / 2, y: centerY }) {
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
      if (s.parent === rack.storage) continue
      const dx = (s.angle % 180 ? h : w) / 2 + atlas.pad,
        dy = (s.angle % 180 ? w : h) / 2 + atlas.pad
      minX = Math.min(minX, s.x - dx)
      minY = Math.min(minY, s.y - dy)
      maxX = Math.max(maxX, s.x + dx)
      maxY = Math.max(maxY, s.y + dy)
    }
    const extentX = Math.max(WIDTH / 2 - minX, maxX - WIDTH / 2)
    const extentY = Math.max(HEIGHT / 2 - minY, maxY - HEIGHT / 2)
    zoomTarget = Math.min(
      1,
      app.screen.width / (2 * extentX) / base,
      Math.min(centerY - options.dock.offsetHeight, app.screen.height - centerY) / extentY / base,
    )
    if (zoomTarget > 0.95) zoomTarget = 1
    gsap.to(camera, {
      x: WIDTH / 2,
      y: HEIGHT / 2,
      zoom: zoomTarget,
      duration: motion ? 0.22 : 0,
      onUpdate: updateCamera,
    })
  }
  const pointers = new Map<number, Point>()
  let velocity = { x: 0, y: 0 },
    lastMove = 0
  let tap: Point | undefined,
    lastTap: Point | undefined,
    lastTime = 0
  let twist = 0
  let gesture: 'pinch' | 'turn' | undefined
  let initialPinch: ReturnType<typeof pinch>
  function pinch() {
    const [a, b] = pointers.values()
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
      d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    }
  }
  function point(e: MouseEvent) {
    return { x: e.clientX, y: e.clientY - host.offsetTop }
  }
  canvas.addEventListener(
    'contextmenu',
    (e) => {
      e.preventDefault()
      if (!e.isTrusted || !options.hard) return
      if (pointers.size) return
      stop()
      const p = point(e),
        id = hit(p)
      if (id !== undefined) {
        grab(id, world(p))
        release(p, 1)
        canvas.style.cursor = 'grab'
      }
    },
    { signal },
  )
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isTrusted || e.button !== 0 || pointers.size >= 2) return
      stop()
      canvas.setPointerCapture(e.pointerId)
      const p = point(e)
      pointers.set(e.pointerId, p)
      velocity = { x: 0, y: 0 }
      lastMove = e.timeStamp
      if (pointers.size === 2) {
        gesture = options.hard && (pending !== undefined || held) ? undefined : 'pinch'
        initialPinch = pinch()
        twist = 0
        tap = undefined
        lastTap = undefined
        if (held && !options.hard) release(p, 0, true)
        if (gesture) pending = undefined
        return
      }
      const id = hit(p)
      tap = p
      if (
        id !== undefined &&
        (e.pointerType === 'touch' ||
          puzzle.groups[id] === puzzle.fixed ||
          puzzle.groups[id].ids.length > 1)
      ) {
        pending = id
        pressedAt = e.timeStamp
      } else if (id !== undefined) grab(id, world(p))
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
        if (!pointers.size) canvas.style.cursor = hit(p) !== undefined ? 'grab' : 'move'
        return
      }
      if (pointers.size === 2) {
        const old = pinch()
        pointers.set(e.pointerId, p)
        const next = pinch()
        const delta = next.angle - old.angle
        twist += Math.atan2(Math.sin(delta), Math.cos(delta))
        const from = gesture ? old : initialPinch
        if (!gesture) {
          // Wait for intent before detaching a piece under either finger.
          if (Math.abs(twist) > 0.26) {
            gesture = 'turn'
            if (pending !== undefined) grab(pending, world([...pointers.values()][0]))
          } else if (
            Math.abs(next.d - initialPinch.d) > 5 ||
            Math.hypot(next.x - initialPinch.x, next.y - initialPinch.y) > 5
          ) {
            gesture = 'pinch'
            if (held) release(p, 0, true)
          } else return
          pending = undefined
        }
        if (gesture === 'turn' && held) {
          if (Math.abs(twist) >= Math.PI * 0.28) {
            const direction = Math.sign(twist)
            turnAround(held, center(pickedId), direction)
            twist -= (direction * Math.PI) / 2
            const first = world([...pointers.values()][0])
            anchor = { x: first.x - held.x, y: first.y - held.y }
            moveGroup(held)
          }
          return
        }
        const origin = world(from)
        camera.zoom = zoomTarget = clampZoom((camera.zoom * next.d) / from.d)
        const now = world(next)
        camera.x += origin.x - now.x
        camera.y += origin.y - now.y
        updateCamera()
        return
      }
      pointers.set(e.pointerId, p)
      if (tap && Math.hypot(p.x - tap.x, p.y - tap.y) > 4) {
        if (pending !== undefined) grab(pending, world(tap), e.timeStamp - pressedAt >= 400)
        pending = undefined
        tap = undefined
      }
      if (pending !== undefined) return
      const pos = world(p)
      if (held) {
        held.x = pos.x - anchor.x
        held.y = pos.y - anchor.y
        moveGroup(held)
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
    if (!pointers.delete(e.pointerId)) return
    if (pointers.size) {
      velocity = { x: 0, y: 0 }
      pending = undefined
      lastMove = e.timeStamp
      if (held) {
        const first = world([...pointers.values()][0])
        anchor = { x: first.x - held.x, y: first.y - held.y }
      }
      return
    }
    if (pending !== undefined && tap && options.hard && e.type === 'pointerup')
      grab(pending, world(tap))
    pending = undefined
    if (held) release(point(e), options.hard && tap ? 1 : 0, e.type !== 'pointerup')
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
  const previous = { ...camera }
  let settled: number | undefined
  function save(edited = true, closing = false) {
    if (signal.aborted || options.room) return
    if (settled !== undefined) edited = true
    clearTimeout(settled)
    settled = undefined
    // Layer order preserves overlapping piles as well as the order inside trays.
    const order = [fixed, loose, rack.storage, picked].flatMap((layer) =>
      layer.children.map((s) => Number(s.label)),
    )
    options.onSave(
      {
        sequence,
        puzzle: puzzle.snapshot(),
        order,
        // GSAP attaches a non-serializable cache to animated objects.
        camera: { x: camera.x, y: camera.y, zoom: camera.zoom },
        active: rack.active,
        page: rack.page,
        outline: outline.visible,
        session: session.snapshot(performance.now()),
      },
      edited,
      closing,
    )
  }
  function activePlay() {
    return started && puzzle.fixed.ids.length !== size
  }
  function suspend() {
    session.pause(performance.now())
    save(!!held, true)
  }
  function resume() {
    if (activePlay() && !document.hidden) session.resume(performance.now())
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? suspend() : resume()), {
    signal,
  })
  window.addEventListener('pagehide', suspend, { signal })
  window.addEventListener('pageshow', resume, { signal })
  const heartbeat = window.setInterval(() => {
    if (activePlay() && !document.hidden && !held && !pointers.size && !settled) save(false)
  }, 5000)
  const observer = new ResizeObserver(() => {
    rack.refresh()
    invalidate()
  })
  observer.observe(host)
  observer.observe(options.dock)
  observer.observe(toolbar)
  signal.addEventListener(
    'abort',
    () => {
      clearTimeout(settled)
      if (peer) gsap.killTweensOf(peer.children)
      delete host.dataset.partner
      delete host.dataset.dragging
      clearInterval(heartbeat)
      observer.disconnect()
      clearFinish?.()
      gsap.killTweensOf([camera, lift, ...stage.children, ...sprites])
      cancelAnimationFrame(raf)
      const frameSource = frame.texture.source,
        outlineSource = outline.texture.source
      app.destroy(true, { children: true, texture: true })
      frameSource.destroy()
      outlineSource.destroy()
      atlas.source.destroy()
    },
    { once: true },
  )
  function dot(host: boolean) {
    const dot = carry.addChild(
      new Graphics()
        .circle(0, 0, 6)
        .fill(host ? 0x147567 : 0xb45833)
        .stroke({ width: 2, color: 0xffffff }),
    )
    dot.visible = false
    return dot
  }
  const marker = options.room && dot(options.room.host)
  const peer = options.room && carry.addChild(new Container())
  const peerDot = options.room && dot(!options.room.host)
  let peerSeen = 0
  let remote: (Grip & Position) | undefined
  function holding(next?: Grip & Position) {
    if (!peer || !peerDot) return
    peerSeen = performance.now()
    if (!next || next.piece !== remote?.piece) {
      for (const copy of peer.removeChildren()) {
        sprites[Number(copy.label)].renderable = true
        gsap.killTweensOf(copy)
        copy.destroy()
      }
      peerDot.visible = false
      delete host.dataset.partner
      if (next) {
        const g = puzzle.groups[next.piece]
        const ids = g === puzzle.fixed || (next.separate && !g.tray) ? [next.piece] : g.ids
        for (const id of ids) {
          sprites[id].renderable = false
          const copy = silhouette(peer, id)
          copy.label = String(id)
          copy.alpha = 0.94
        }
        peerDot.visible = true
        host.dataset.partner = 'holding'
      }
    }
    if (next) {
      for (const copy of peer.children) {
        const id = Number(copy.label)
        const p = rotate({ x: pieces[id].x + w / 2, y: pieces[id].y + h / 2 }, next.turn)
        const x = p.x + next.x,
          y = p.y + next.y
        copy.angle = next.turn * 90
        if (motion && remote?.piece === next.piece)
          gsap.to(copy, {
            x,
            y,
            duration: 0.08,
            ease: 'none',
            overwrite: true,
            onUpdate: invalidate,
          })
        else copy.position.set(x, y)
        if (id === next.piece) peerDot.position.set(x, y)
      }
      peerDot.scale.set(1 / (base * camera.zoom))
    }
    remote = next
    invalidate()
  }
  let first = true
  const live =
    options.room &&
    connect(options.room, signal, {
      status: options.onPresence,
      notice: options.onNotice,
      holding,
      cancel() {
        pending = undefined
        pointers.clear()
        if (held) release({ x: 0, y: 0 }, 0, true)
      },
      display(board, initial) {
        pending = undefined
        const was = puzzle.fixed.ids.length
        puzzle.restore(board.puzzle)
        // Reapply our pickup over a concurrent drop without moving the local hand.
        if (held) {
          puzzle.lift(pickedId, held.ids.length === 1)
          for (const id of held.ids) puzzle.groups[id] = held
        }
        gsap.killTweensOf(sprites)
        for (const id of board.order) if (puzzle.groups[id] !== held) place(id)
        if (rack.active && !puzzle.trays.includes(rack.active)) rack.show()
        else rack.refresh()
        const count = puzzle.fixed.ids.length
        onPlaced(count)
        if (count === size && !clearFinish) {
          rack.show()
          reset()
          if (!initial) options.onSnap(true)
          const result = session.finish(size, performance.now())
          clearFinish = celebrate(stage, image, motion && !initial, invalidate, () =>
            options.onFinish(result),
          )
        } else if (count !== size) {
          clearFinish?.()
          clearFinish = undefined
          if (!initial && count > was) options.onSnap(false)
          if (first) reset()
        }
        first = false
        invalidate()
      },
    })
  for (const id of saved?.order ?? pieces.map((p) => p.id)) place(id)
  rack.show(saved?.active, saved?.page)
  outline.visible = saved?.outline ?? true
  onPlaced(puzzle.fixed.ids.length)
  onZoom(Math.round(camera.zoom * 100))
  if (puzzle.fixed.ids.length === size) {
    clearFinish = celebrate(stage, image, false, invalidate, () => {})
  } else resume()
  draw()
  if (!saved) save()
  return {
    save,
    peek() {
      record({ kind: 'peek' })
      save()
    },
    zoom,
    reset,
    tray,
    flip(by: number) {
      rack.flip(by)
      save()
      invalidate()
    },
    outlines(visible: boolean) {
      outline.visible = visible
      save()
      invalidate()
    },
  }
}
