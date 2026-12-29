import { useEffect, useRef } from 'react'

// Draw once per resize. Keep the backdrop still when the globe moves.
export default function Starfield() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = canvas.current!
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth,
        h = el.clientHeight
      const dpr = Math.min(2, devicePixelRatio || 1)
      el.width = w * dpr
      el.height = h * dpr
      const ctx = el.getContext('2d')!
      ctx.scale(dpr, dpr)
      let seed = 4387
      function rand() {
        seed = (seed * 16807) % 2147483647
        return seed / 2147483647
      }
      for (let i = 0; i < (w * h) / 440; i++) {
        const x = rand() * w,
          y = rand() * h
        const glow = rand() ** 8
        ctx.fillStyle = rand() < 0.8 ? '#bbd4ff' : '#ffedc7'
        ctx.globalAlpha = (0.13 + rand() * 0.38 + glow * 0.29) * Math.min(1, 0.35 + (x / w) * 1.3)
        if (glow > 0.8) {
          ctx.shadowBlur = 4
          ctx.shadowColor = '#ccdeff'
        }
        ctx.beginPath()
        ctx.arc(x, y, 0.25 + rand() * 0.36 + glow * 0.55, 0, Math.PI * 2)
        ctx.fill()
        ctx.shadowBlur = 0
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return <canvas ref={canvas} className="stars" aria-hidden />
}
