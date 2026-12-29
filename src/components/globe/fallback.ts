const DEG = Math.PI / 180
const saturate = (value: number) => Math.max(0, Math.min(1, value))

// Grade the daytime image once. A second texture packs land, borders, city
// lights and cloud density, avoiding four full-resolution reads on every draw.
function makeMap(
  day: HTMLImageElement,
  night: HTMLImageElement,
  borders: HTMLCanvasElement,
  clouds: HTMLImageElement,
  size: number,
) {
  const source = document.createElement('canvas')
  const width = (source.width = Math.min(day.naturalWidth, size * 4))
  const height = (source.height = width / 2)
  const ctx = source.getContext('2d', { willReadFrequently: true })!
  function read(image: CanvasImageSource) {
    ctx.drawImage(image, 0, 0, width, height)
    return ctx.getImageData(0, 0, width, height).data
  }
  const terrain = read(day)
  const mask = read(borders)
  const lights = read(night)
  const weather = read(clouds)
  for (let i = 0; i < mask.length; i += 4) {
    const land = mask[i] / 255
    const r = terrain[i],
      g = terrain[i + 1],
      b = terrain[i + 2]
    const sand = saturate((r - g) / 22)
    terrain[i] = (18 + 0.61 * r + 20 * sand) * land + (5 + 0.14 * r) * (1 - land)
    terrain[i + 1] = (53 + 0.46 * g - 5 * sand) * land + (22 + 0.58 * g) * (1 - land)
    terrain[i + 2] = (70 + 0.46 * b - 43 * sand) * land + (35 + 0.68 * b) * (1 - land)
    mask[i + 2] = Math.max(0, lights[i] - 16)
    mask[i + 3] = (weather[i] * weather[i]) / 210
  }
  return { terrain, mask, width, height }
}

/** Orthographic software renderer. Angles are in degrees, radius in device pixels. */
export function fallback(
  canvas: HTMLCanvasElement,
  day: HTMLImageElement,
  night: HTMLImageElement,
  borders: HTMLCanvasElement,
  clouds: HTMLImageElement,
) {
  const ctx = canvas.getContext('2d')!
  const size = window.matchMedia('(pointer: coarse)').matches ? 384 : 560
  const { terrain, mask, width, height } = makeMap(day, night, borders, clouds, size)
  const buffer = document.createElement('canvas')
  buffer.width = buffer.height = size
  const surface = buffer.getContext('2d')!
  const frame = surface.createImageData(size, size)
  const { data } = frame

  // The inverse projection only changes on north/south drag. Spinning around
  // the axis or drifting clouds just shifts the columns of the texture.
  const columns = new Float32Array(size * size)
  const rows = new Uint32Array(size * size)
  let previousLat = NaN

  return (
    lng: number,
    lat: number,
    radius: number,
    sunLng: number,
    sunLat: number,
    seconds: number,
    atmosphere: boolean,
  ) => {
    const sin = Math.sin(lat * DEG)
    const cos = Math.cos(lat * DEG)
    const reproject = previousLat !== lat
    previousLat = lat
    const offset = (lng / 360 + 0.5) * width
    const drift = ((((seconds * 0.0018) % 1) + 1) % 1) * width

    // Express the solar direction in the camera's east, north, forward basis.
    const delta = (sunLng - lng) * DEG
    const horizontal = Math.cos(sunLat * DEG)
    const vertical = Math.sin(sunLat * DEG)
    const sunX = horizontal * Math.sin(delta)
    const sunY = vertical * cos - horizontal * Math.cos(delta) * sin
    const sunZ = vertical * sin + horizontal * Math.cos(delta) * cos

    for (let row = 0; row < size; row++) {
      const y = 1 - ((row + 0.5) * 2) / size
      for (let col = 0; col < size; col++) {
        const x = ((col + 0.5) * 2) / size - 1
        const depth = 1 - x * x - y * y
        if (depth <= 0) continue
        const z = Math.sqrt(depth)
        const index = row * size + col
        if (reproject) {
          columns[index] = (width * Math.atan2(x, z * cos - y * sin)) / (2 * Math.PI)
          const v = 0.5 - Math.asin(y * cos + z * sin) / Math.PI
          rows[index] = Math.min(height - 1, Math.floor(v * height)) * width
        }
        const u = columns[index] + offset
        const tx = u - Math.floor(u / width) * width
        const p = (rows[index] + Math.floor(tx)) * 4

        // A narrow warm transition at the horizon, with city emission only
        // where the sun is already below it.
        const solar = x * sunX + y * sunY + z * sunZ
        const t = saturate((solar + 0.13) / 0.34)
        const daylit = t * t * (3 - 2 * t)
        const twilight = 4 * daylit * (1 - daylit)
        const light = daylit * (0.62 + 0.38 * solar)
        const land = mask[p] / 255
        const lines = mask[p + 1]
        const cities = mask[p + 2] * 2.1 * saturate(-solar * 7)
        const air = (1 - z) ** 3 * (0.24 + 0.74 * daylit + 0.18 * twilight)

        let cloud = 0,
          glint = 0
        if (atmosphere) {
          // Interpolate during slow sub-pixel drift, wrapping at the date line.
          const shifted = tx - drift
          const c = shifted < 0 ? shifted + width : shifted
          const left = Math.floor(c)
          const a = (rows[index] + left) * 4 + 3
          const b = left === width - 1 ? a - (width - 1) * 4 : a + 4
          cloud = (mask[a] + (mask[b] - mask[a]) * (c - left)) * (0.06 + 0.44 * light)

          // Evaluate ripples only in the sun's small reflection on the water.
          const reflection = 2 * solar * z - sunZ
          if (land < 0.5 && solar > 0 && reflection > 0.9) {
            const phase = y * 470 + x * 43 + seconds * 2 + Math.sin(x * 115 + y * 62 + seconds)
            const ripple = Math.sin(phase) * Math.sin(x * 145 - y * 173 - seconds)
            glint = (reflection - 0.9) ** 2 * (5150 + 1750 * ripple) * daylit
          }
        }

        const red = 3 + 7 * land + terrain[p] * light + 0.1 * lines + cities
        const green = 9 + 12 * land + terrain[p + 1] * light + 0.15 * lines + 0.58 * cities
        const blue = 21 + 16 * land + terrain[p + 2] * light + 0.19 * lines + 0.2 * cities
        const i = index * 4
        data[i] = red + 32 * twilight + 0.88 * cloud + glint + 78 * air
        data[i + 1] = green + 12 * twilight + 0.96 * cloud + 0.92 * glint + 158 * air
        data[i + 2] = blue + 10 * twilight + cloud + 0.75 * glint + 245 * air
        data[i + 3] = 255
      }
    }
    surface.putImageData(frame, 0, 0)
    const cx = canvas.width / 2
    const cy = canvas.height / 2
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const haze = ctx.createRadialGradient(cx, cy, radius, cx, cy, radius * 1.18)
    haze.addColorStop(0, 'rgba(108, 185, 255, 0.72)')
    haze.addColorStop(0.11, 'rgba(57, 135, 242, 0.19)')
    haze.addColorStop(0.5, 'rgba(32, 106, 228, 0.055)')
    haze.addColorStop(1, 'rgba(32, 106, 228, 0)')
    ctx.fillStyle = haze
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(buffer, cx - radius, cy - radius, radius * 2, radius * 2)
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, 2 * Math.PI)
    ctx.strokeStyle = 'rgba(180, 220, 255, 0.67)'
    ctx.lineWidth = Math.max(1, radius / 300)
    ctx.stroke()
  }
}
