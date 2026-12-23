import { Container, Graphics, Sprite, Texture } from 'pixi.js'
import gsap from 'gsap'
import { WIDTH, HEIGHT } from './puzzle'

export function celebrate(
  stage: Container,
  image: HTMLImageElement,
  motion: boolean,
  draw: () => void,
  done: () => void,
) {
  const layer = stage.addChild(new Container())
  const picture = layer.addChild(Sprite.from(image))
  picture.alpha = 0
  const strip = document.createElement('canvas')
  strip.width = 480
  strip.height = 1
  const ctx = strip.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 0, 480, 0)
  gradient.addColorStop(0, '#fffbd800')
  gradient.addColorStop(0.55, '#fffad681')
  gradient.addColorStop(1, '#ffffff00')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 480, 1)
  const shine = layer.addChild(new Sprite(Texture.from(strip)))
  shine.height = HEIGHT
  shine.skew.x = 0.31
  shine.x = -strip.width
  shine.mask = layer.addChild(new Graphics().rect(0, 0, WIDTH, HEIGHT).fill(0xffffff))
  const animation = gsap.timeline({ onUpdate: draw, onComplete: done })
  animation.to(picture, { alpha: 0.88, duration: motion ? 0.75 : 0 })
  if (motion) animation.to(shine, { x: WIDTH + 400, duration: 1.16, ease: 'sine.inOut' }, 0.22)
  return () => {
    animation.kill()
    layer.destroy({ children: true, texture: true, textureSource: true })
    draw()
  }
}
