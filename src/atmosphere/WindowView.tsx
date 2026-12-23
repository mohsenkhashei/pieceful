import { useEffect, useRef } from 'react'
import { random } from '../engine/puzzle'

export const scenes = { sea: 'Seaside', rain: 'Rainfall', forest: 'Forest', city: 'City lights' }
export type Scene = keyof typeof scenes

export function WindowView({ scene }: { scene: Scene }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const still = matchMedia('(prefers-reduced-motion: reduce)')
    const rand = random(724)
    const motes = Array.from({ length: 380 }, () => ({
      x: rand(),
      y: rand(),
      depth: rand(),
      phase: rand() * Math.PI * 2,
    }))
    let frame = 0,
      last = -100,
      width = 0,
      height = 0
    function resize() {
      const ratio = Math.min(devicePixelRatio, 1.5)
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = width * ratio
      canvas.height = height * ratio
      ctx.scale(ratio, ratio)
      draw(0)
    }
    function draw(t: number) {
      ctx.clearRect(0, 0, width, height)
      // Match the centered cover crop of the panoramic photograph.
      const w = Math.max(width, height * 3),
        h = w / 3
      const left = (width - w) / 2,
        top = (height - h) / 2
      if (scene === 'rain') {
        for (const { x, y, depth: d, phase } of motes) {
          const u = x * width
          const v = ((y + t * (0.55 + d * 0.7)) % 1) * height
          ctx.strokeStyle = 'rgba(229,243,255,.28)'
          ctx.lineWidth = 0.5 + d * 0.45
          ctx.beginPath()
          ctx.moveTo(u, v)
          ctx.lineTo(u - 3 * d, v + 16 * d)
          ctx.stroke()
          if (d < 0.5) continue
          const r = 1 + 2 * d * d
          const run = t * 0.055 + phase
          const dropY = ((y + run - Math.sin(run * Math.PI * 2) / Math.PI / 2) % 1) * height
          const dropX = u + Math.sin(run * 7) * 1.5
          const glass = ctx.createLinearGradient(dropX, dropY - r, dropX, dropY + r)
          glass.addColorStop(0, '#203c5366')
          glass.addColorStop(0.6, '#e0ebf133')
          glass.addColorStop(1, '#ffffffc0')
          ctx.fillStyle = glass
          ctx.beginPath()
          ctx.ellipse(
            dropX,
            dropY,
            r * 0.74,
            r * (1.25 - 0.36 * Math.cos(run * Math.PI * 2)),
            0.1,
            0,
            Math.PI * 2,
          )
          ctx.fill()
        }
      } else if (scene === 'forest') {
        for (const { x, y, depth: d, phase } of motes.slice(0, 65)) {
          const gust = t + phase
          const u = ((x + (t + 0.55 * Math.sin(t * 0.9)) * d * 0.06) % 1) * (width + 60) - 30
          const v = ((y + t * d * 0.078) % 1) * (height + 50) - 25 + 12 * Math.sin(gust)
          ctx.fillStyle = d > 0.72 ? '#708022ba' : '#ffeda190'
          ctx.beginPath()
          ctx.ellipse(
            u,
            v,
            d > 0.72 ? 6 * d : 1.7,
            0.6 + d * 1.3,
            Math.sin(gust * 1.3) + 0.3,
            0,
            Math.PI * 2,
          )
          ctx.fill()
        }
      } else {
        const sea = scene === 'sea'
        for (const { x, y, depth: d, phase } of motes) {
          if (!sea && d < 0.52) {
            const blink = 0.5 + 0.5 * Math.sin(t * 1.6 + phase)
            ctx.fillStyle = 'rgba(255,225,154,' + blink * 0.88 + ')'
            ctx.fillRect(left + w * x, top + h * (0.54 + y * 0.082), 1 + d * 3, 1.4)
            continue
          }
          const depth = y * y
          const u = sea ? 0.185 + x * 0.62 : x
          const wave = phase + t * (1.4 + d)
          const v = sea ? 0.501 + depth * 0.175 : 0.65 + depth * 0.22
          if (sea && ((u < 0.29 && v > 0.57) || (u > 0.69 && v > 0.55))) continue
          const brightness = (1 + Math.sin(wave * 2)) / 2
          const shimmer = sea ? 1 - Math.min(1, Math.abs(u - 0.625) * 6) : 0.5
          ctx.fillStyle = 'rgba(255,250,217,' + brightness * (0.28 + 0.55 * shimmer) + ')'
          ctx.beginPath()
          ctx.ellipse(
            left + u * w + Math.sin(wave) * 3,
            top + v * h + Math.cos(wave) * 2,
            (1 + depth * 7) * brightness + 0.3,
            0.35 + d * 0.55,
            0,
            0,
            Math.PI * 2,
          )
          ctx.fill()
        }
        if (sea) {
          ctx.lineWidth = 1
          for (let i = 0; i < 7; i++) {
            const k = (t * 0.095 + i / 7) % 1
            const waterline = top + h * (0.508 + 0.15 * k)
            for (let band = 0; band < 6; band++) {
              const a = 0.305 + band * 0.054 + 0.016 * Math.sin(i + band * 9 + t * 0.65)
              const length = 0.013 + 0.009 * Math.cos(i + band * 3 + t * 0.45)
              ctx.strokeStyle = 'rgba(255,250,225,' + Math.sin(k * Math.PI) * 0.35 + ')'
              ctx.beginPath()
              for (let x = a; x < a + length; x += 0.001) {
                ctx.lineTo(
                  left + x * w,
                  waterline + Math.sin(x * 112 + band + t) * k * 3 + Math.sin(x * 585 + i) * 0.55,
                )
              }
              ctx.stroke()
            }
          }
        }
      }
    }
    function loop(now: number) {
      if (now - last > 1000 / 25) {
        draw(now / 1000)
        last = now
      }
      frame = requestAnimationFrame(loop)
    }
    function start() {
      cancelAnimationFrame(frame)
      if (!still.matches && !document.hidden) frame = requestAnimationFrame(loop)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    still.addEventListener('change', start)
    document.addEventListener('visibilitychange', start)
    start()
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      still.removeEventListener('change', start)
      document.removeEventListener('visibilitychange', start)
    }
  }, [scene])
  return (
    <div
      className="window"
      aria-hidden="true"
      style={{ backgroundImage: 'url(/scenes/' + scene + '.webp)' }}
    >
      <canvas ref={ref} />
      <div className="casement" />
    </div>
  )
}
