import { feature, mesh } from 'topojson-client'
import type { GeometryCollection, MultiPolygon, Topology } from 'topojson-specification'
import countries from 'world-atlas/countries-110m.json'
import daylight from '../../assets/earth_daymap.jpg'
import night from '../../assets/earth_nightmap.jpg'
import clouds from '../../assets/earth_clouds.jpg'
import { fragmentShader, vertexShader } from './utils/globeShaders'
import { sunAt, vector } from './utils/globePositionUtils'
import { fallback } from './fallback'

// Draw geographic data once, keeping land and boundary masks in separate channels.
function mapTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 2048
  const ctx = canvas.getContext('2d')!
  const data = countries as unknown as Topology<{
    countries: GeometryCollection
    land: GeometryCollection<MultiPolygon>
  }>
  const scale = canvas.width / 360
  // Unwrap each path at the date line, then repeat its overflow on the other
  // side of the texture. Otherwise Fiji and Siberia draw stripes around Earth.
  const line = (points: number[][], fill: boolean) => {
    const start = points[0][0]
    let lng = start
    let west = start
    let east = start
    const path = points.map(([x, y]) => {
      lng = x + 360 * Math.round((lng - x) / 360)
      west = Math.min(west, lng)
      east = Math.max(east, lng)
      return [(180 + lng) * scale, (90 - y) * scale]
    })
    // A ring winding all the way around Antarctica closes at the South Pole.
    if (fill && Math.abs(lng - start) > 180) {
      path.push([(180 + lng) * scale, canvas.height], [(180 + start) * scale, canvas.height])
    }
    const trace = (offset: number) => {
      ctx.moveTo(path[0][0] + offset, path[0][1])
      for (let i = 1; i < path.length; i++) ctx.lineTo(path[i][0] + offset, path[i][1])
    }
    trace(0)
    if (west < -180) trace(canvas.width)
    if (east > 180) trace(-canvas.width)
  }
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#f00'
  for (const shape of feature(data, data.objects.land).features) {
    if (shape.geometry.type !== 'MultiPolygon') continue
    for (const polygon of shape.geometry.coordinates) {
      ctx.beginPath()
      polygon.forEach((ring) => line(ring, true))
      ctx.fill('evenodd')
    }
  }
  ctx.globalCompositeOperation = 'lighter'
  ctx.strokeStyle = '#0f0'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  mesh(data, data.objects.countries).coordinates.forEach((points) => line(points, false))
  ctx.stroke()
  return canvas
}

async function load(src: string) {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}

function renderer(canvas: HTMLCanvasElement, layers: TexImageSource[]) {
  const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: false, depth: false })
  if (!gl) return null
  const program = gl.createProgram()!
  function attach(type: number, source: string) {
    const shader = gl!.createShader(type)!
    gl!.shaderSource(shader, source)
    gl!.compileShader(shader)
    gl!.attachShader(program, shader)
    gl!.deleteShader(shader)
  }
  attach(gl.VERTEX_SHADER, vertexShader)
  attach(gl.FRAGMENT_SHADER, fragmentShader)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  gl.useProgram(program)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const locations = {
    center: uniform('center'),
    radius: uniform('radius'),
    view: uniform('view'),
    sun: uniform('sun'),
    seconds: uniform('seconds'),
    atmosphere: uniform('atmosphere'),
  }
  const textures = layers.map((source, index) => {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + index)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.uniform1i(uniform(['dayMap', 'nightMap', 'atlas', 'clouds'][index]), index)
    return texture
  })
  return {
    draw(
      lng: number,
      lat: number,
      radius: number,
      sunLng: number,
      sunLat: number,
      seconds: number,
      atmosphere: boolean,
    ) {
      const { width, height } = canvas
      gl.viewport(0, 0, width, height)
      gl.uniform2f(locations.center, width / 2, height / 2)
      gl.uniform1f(locations.radius, radius)
      gl.uniform3fv(locations.view, vector({ lat, lng }).toArray())
      gl.uniform3fv(locations.sun, vector({ lat: sunLat, lng: sunLng }).toArray())
      gl.uniform1f(locations.seconds, seconds)
      gl.uniform1i(locations.atmosphere, atmosphere ? 1 : 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() {
      textures.forEach((t) => gl.deleteTexture(t))
      gl.deleteProgram(program)
    },
  }
}

export async function earth(host: HTMLElement, signal: AbortSignal) {
  const [dayImage, nightImage, cloudImage] = await Promise.all([daylight, night, clouds].map(load))
  if (signal.aborted) return
  const borders = mapTexture()
  let canvas = document.createElement('canvas')
  const gpu = renderer(canvas, [dayImage, nightImage, borders, cloudImage])
  host.prepend(canvas)
  let draw = gpu?.draw
  let software = false
  function switchToCanvas() {
    const replacement = document.createElement('canvas')
    canvas.replaceWith(replacement)
    canvas = replacement
    draw = fallback(canvas, dayImage, nightImage, borders, cloudImage)
    software = true
  }
  if (!draw) switchToCanvas()
  else canvas.addEventListener('webglcontextlost', switchToCanvas, { once: true, signal })
  signal.addEventListener(
    'abort',
    () => {
      gpu?.dispose()
      canvas.remove()
    },
    { once: true },
  )
  let last = ''
  return (
    lng: number,
    lat: number,
    r: number,
    now: number,
    w: number,
    h: number,
    scale: number,
    seconds: number,
    atmosphere: boolean,
  ) => {
    const animationFrame = atmosphere ? Math.floor(seconds * (software ? 12 : 30)) : 0
    const signature = [lng, lat, r, Math.floor(now / 1000), w, h, scale, animationFrame, atmosphere].join(',')
    if (last === signature && canvas.width === w && canvas.height === h) return
    last = signature
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    const sun = sunAt(now)
    draw!(lng, lat, r * scale, sun.lng, sun.lat, seconds, atmosphere)
  }
}
