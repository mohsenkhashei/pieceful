import { Container, Graphics, Sprite } from 'pixi.js'
import { type Group, type Point, Puzzle, rotate } from './puzzle'

export type TrayState = {
  names: { name: string; count: number }[]
  active?: string
  page: number
  pages: number
}

export function createRack(
  puzzle: Puzzle,
  layer: Container,
  sprites: Sprite[],
  dock: HTMLElement,
  host: HTMLElement,
  report: (state: TrayState) => void,
) {
  const panel = layer.addChild(new Graphics())
  const storage = layer.addChild(new Container())
  let active: string | undefined
  let page = 0
  const { w, h, pieces } = puzzle.layout
  let slots: Group[] = []
  let slotWidth = 0

  function bounds() {
    const box = dock.getBoundingClientRect()
    box.y -= host.offsetTop
    return box
  }
  function draw() {
    panel.clear()
    for (const sprite of storage.children) sprite.visible = false
    if (!active || !dock.offsetWidth) return
    const box = bounds()
    const { x, y, width, height } = box
    panel
      .roundRect(x, y + 3, width, height, 19)
      .fill({ color: 0x452d12, alpha: 0.25 })
      .roundRect(x, y, width, height, 19)
      .fill(0xfffaef)
      .roundRect(x + 6, y + 44, width - 12, height - 50, 14)
      .fill(0x61816b)
      .stroke({ width: 2, color: 0x4d6e57 })
    const capacity = Math.max(1, Math.floor((width - 12) / 75))
    slotWidth = (width - 12) / capacity
    const groups = [...new Set(storage.children.map((s) => puzzle.groups[Number(s.label)]))].filter(
      (g) => g.tray === active,
    )
    const pages = Math.max(1, Math.ceil(groups.length / capacity))
    page = Math.max(0, Math.min(page, pages - 1))
    slots = groups.slice(page * capacity, (page + 1) * capacity)
    slots.forEach((group, index) => {
      const points = group.ids.map((id) => rotate(pieces[id], group.turn))
      const xs = points.map((p) => p.x),
        ys = points.map((p) => p.y)
      const left = Math.min(...xs),
        right = Math.max(...xs),
        top = Math.min(...ys),
        bottom = Math.max(...ys)
      const scale = Math.min(
        slotWidth / (right - left + 1.55 * (group.turn % 2 ? h : w)),
        (height - 50) / (bottom - top + 1.55 * (group.turn % 2 ? w : h)),
      )
      group.ids.forEach((id, i) => {
        const sprite = sprites[id]
        sprite.visible = true
        sprite.scale.set(scale)
        sprite.angle = group.turn * 90
        sprite.position.set(
          x + 6 + (index + 0.5) * slotWidth + (points[i].x - (left + right) / 2) * scale,
          y + 19 + height / 2 + (points[i].y - (top + bottom) / 2) * scale,
        )
      })
    })
    return pages
  }

  function show(name?: string, next = 0) {
    active = name
    page = next
    dock.hidden = !name
    const pages = draw() ?? 1
    const names = puzzle.trays.map((name) => ({
      name,
      count: puzzle.groups.filter((g) => g.tray === name).length,
    }))
    report({ active, page, pages, names })
  }
  function contains(p: Point) {
    if (!active) return false
    const r = bounds()
    return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom
  }
  function hit(p: Point) {
    const box = bounds()
    if (p.y < box.top + 44) return
    return slots[Math.floor((p.x - box.left - 6) / slotWidth)]
  }
  return {
    storage,
    show,
    hit,
    contains,
    refresh: () => show(active, page),
    flip: (by: number) => show(active, page + by),
    get active() {
      return active
    },
    get page() {
      return page
    },
  }
}
