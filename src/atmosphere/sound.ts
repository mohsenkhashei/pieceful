import type { Scene } from './WindowView'

export function createSound() {
  let context: AudioContext | undefined
  let ambience: GainNode | undefined
  let buffer: AudioBuffer | undefined
  let stopScene: (() => void) | undefined
  let effects = true
  function unlock() {
    if (!window.AudioContext) return
    try {
      context ??= new AudioContext()
    } catch {
      return
    }
    const ctx = context
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    return ctx
  }
  function noise(ctx: AudioContext) {
    if (!buffer) {
      buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    const src = ctx.createBufferSource()
    src.buffer = buffer
    return src
  }
  function note(
    ctx: AudioContext,
    out: AudioNode,
    freq: number,
    volume: number,
    start: number,
    duration: number,
    end = freq,
  ) {
    const voice = ctx.createOscillator(),
      gain = ctx.createGain()
    voice.frequency.setValueAtTime(freq, start)
    voice.frequency.exponentialRampToValueAtTime(end, start + duration)
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.015, duration * 0.04))
    gain.gain.exponentialRampToValueAtTime(0.00001, start + duration)
    voice.connect(gain).connect(out)
    voice.start(start)
    voice.stop(start + duration)
  }
  function ambient(scene: Scene, enabled: boolean) {
    stopScene?.()
    stopScene = undefined
    if (!enabled) return
    const ctx = unlock()
    if (!ctx) return
    const mix = ctx.createGain()
    ambience = mix
    mix.connect(ctx.destination)
    mix.gain.setValueAtTime(0, ctx.currentTime)
    mix.gain.setTargetAtTime(0.48, ctx.currentTime, 0.38)
    const sources: AudioScheduledSourceNode[] = []
    const wash = (frequency: number, volume: number, rate: number, depth: number) => {
      const src = noise(ctx),
        filter = ctx.createBiquadFilter(),
        gain = ctx.createGain()
      src.loop = true
      filter.type = 'lowpass'
      filter.frequency.value = frequency
      filter.Q.value = -3
      gain.gain.value = volume
      src.connect(filter).connect(gain).connect(mix)
      const swell = ctx.createOscillator(),
        range = ctx.createGain()
      swell.frequency.value = rate
      range.gain.value = depth
      swell.connect(range).connect(gain.gain)
      swell.start()
      src.start(0, Math.random() * 3)
      sources.push(swell, src)
    }
    if (scene === 'sea') {
      wash(440, 0.38, 0.112, 0.18)
      wash(2700, 0.09, 0.135, 0.079)
    } else if (scene === 'rain') {
      wash(6000, 0.14, 0.08, 0.012)
      wash(660, 0.22, 0.21, 0.03)
    } else if (scene === 'forest') {
      wash(650, 0.23, 0.066, 0.1)
      wash(3600, 0.047, 0.13, 0.036)
    } else if (scene === 'snow') {
      wash(310, 0.31, 0.06, 0.14)
      wash(1150, 0.07, 0.1, 0.04)
    } else if (scene === 'blossom') {
      wash(1250, 0.16, 0.14, 0.04)
      wash(3300, 0.04, 0.22, 0.022)
    } else if (scene === 'aurora') {
      wash(280, 0.28, 0.038, 0.12)
      wash(640, 0.085, 0.07, 0.05)
    } else if (scene === 'dusk') {
      wash(520, 0.22, 0.14, 0.07)
      wash(1800, 0.045, 0.2, 0.027)
    } else {
      wash(210, 0.46, 0.047, 0.18)
      wash(850, 0.083, 0.085, 0.058)
    }
    let timer: number
    const detail = () => {
      if (!document.hidden) {
        const t = ctx.currentTime
        if (scene === 'forest' || scene === 'blossom') {
          const f = (scene === 'forest' ? 1900 : 2650) + Math.random() * 900
          note(ctx, mix, f, 0.022, t, 0.19, f * 1.42)
          note(ctx, mix, f * 1.2, 0.016, t + 0.25, 0.22, f * 0.88)
        } else if (scene === 'rain') {
          note(ctx, mix, 600 + Math.random() * 1350, 0.025, t, 0.055, 410)
        } else if (scene === 'city') {
          note(ctx, mix, 160 + Math.random() * 40, 0.019, t, 2.8, 110)
        } else if (scene === 'dusk') {
          for (let i = 0; i < 4; i++) note(ctx, mix, 3600, 0.007, t + i * 0.12, 0.09, 3800)
        } else if (scene === 'aurora') {
          note(ctx, mix, 220, 0.016, t, 6)
          note(ctx, mix, 330, 0.01, t + 0.5, 5)
        }
      }
      timer = window.setTimeout(
        detail,
        scene === 'rain' ? 60 + Math.random() * 230 : 4800 + Math.random() * 6500,
      )
    }
    if (scene !== 'sea' && scene !== 'snow') detail()
    stopScene = () => {
      clearTimeout(timer)
      mix.gain.setTargetAtTime(0, ctx.currentTime, 0.08)
      for (const src of sources) src.stop(ctx.currentTime + 0.5)
      ambience = undefined
    }
  }
  function snap(finished: boolean) {
    navigator.vibrate?.(finished ? 24 : 10)
    if (!effects) return
    const ctx = unlock()
    if (!ctx) return
    const t = ctx.currentTime
    const click = noise(ctx),
      filter = ctx.createBiquadFilter(),
      gain = ctx.createGain()
    filter.type = 'bandpass'
    filter.frequency.value = 2050
    gain.gain.setValueAtTime(0.19, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045)
    click.connect(filter).connect(gain).connect(ctx.destination)
    click.start(t)
    click.stop(t + 0.05)
    note(ctx, ctx.destination, 540, 0.105, t, 0.05, 185)
    note(ctx, ctx.destination, 290, 0.075, t + 0.014, 0.055, 120)
    if (finished)
      [392, 494, 587, 784].forEach((f, i) =>
        note(ctx, ctx.destination, f, 0.064, t + 0.2 + i * 0.17, 1.7),
      )
  }
  return {
    ambient,
    snap,
    enableEffects(value: boolean) {
      effects = value
      if (value) unlock()
    },
    activate() {
      if (effects || ambience) unlock()
    },
    visibility() {
      if (document.hidden) void context?.suspend()
      else if (context) unlock()
    },
    close() {
      stopScene?.()
      void context?.close()
    },
  }
}
