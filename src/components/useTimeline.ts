import { useEffect, useState } from 'react'
import { day } from './globe/utils/globePositionUtils'

type Mode = 'live' | 'paused' | 'playing'

export function useTimeline(suspended = false) {
  const [now, setNow] = useState(Date.now)
  const [mode, setMode] = useState<Mode>('live')
  const [speed, setSpeed] = useState(600)
  useEffect(() => {
    if (mode === 'paused' || suspended) return
    let start = performance.now()
    const id = setInterval(
      () => {
        const time = performance.now()
        const elapsed = time - start
        start = time
        if (mode === 'live') setNow(Date.now())
        else setNow((n) => Math.floor(n / day) * day + (((n % day) + elapsed * speed) % day))
      },
      mode === 'live' ? 1000 : 60,
    )
    return () => clearInterval(id)
  }, [mode, speed, suspended])
  return { now, setNow, mode, setMode, speed, setSpeed }
}
