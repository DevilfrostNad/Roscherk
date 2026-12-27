import { parseName, accentsFor } from './names'
import { ballpoint } from './ballpoint'
import { upper, lower, hasty, looped } from './letters.js'

export const colors = ['#192782', '#163585', '#297ae6', '#553dbc', '#232332', '#007671']
export const defaults = {
  color: colors[0],
  pressure: 39,
  slant: 18,
  spread: 50,
  clarity: 68,
  ending: 'auto',
  mode: 'auto',
}
export const keep = (v, lo, hi) => Math.max(lo, Math.min(v, hi))
export function board(w, h) {
  const c = document.createElement('canvas')
  c.width = Math.ceil(w)
  c.height = Math.ceil(h)
  return c
}
export function imageOf(src) {
  const i = new Image()
  i.src = src
  return i.decode().then(() => i)
}
export function tight(c, margin = 0) {
  const { width: w, height: h } = c
  const a = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data
  let left = w,
    top = h,
    right = 0,
    bottom = 0
  for (let k = 3; k < a.length; k += 4)
    if (a[k] > 16) {
      const n = k >> 2,
        x = n % w,
        y = (n / w) | 0
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  if (left >= right || top >= bottom) return null
  const pad = margin || Math.max(4, Math.round((right - left) / 50))
  const out = board(right - left + 1 + 2 * pad, bottom - top + 1 + 2 * pad)
  out.getContext('2d', { willReadFrequently: true }).drawImage(c, pad - left, pad - top)
  return out
}
function randomFor(s) {
  let a = 2166136261
  for (let i = 0; i < s.length; i++) a = Math.imul(a ^ s.charCodeAt(i), 16777619)
  return () => {
    a ^= a << 13
    a ^= a >>> 17
    a ^= a << 5
    return (a >>> 0) / 4294967296
  }
}
const samples = new Map()
function plot(path, add) {
  for (const d of path.split('M').slice(1)) {
    let points = samples.get(d)
    if (!points) {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      p.setAttribute('d', 'M' + d)
      const n = Math.ceil(p.getTotalLength() / 1.45)
      points = Array.from({ length: n + 1 }, (_, i) => p.getPointAtLength(i * 1.45))
      if (samples.size < 150) samples.set(d, points)
    }
    add(points)
  }
}
export function generate(name, index, gen, o, res = 780) {
  const rand = randomFor(name + '!' + index + '!' + gen),
    jitter = () => rand() * 2 - 1
  const { family: fam, initials: init, last } = parseName(name, o.order)
  const style = (index + gen * 5) % 12
  // Body size, pitch, lean, rise, initial spacing, curvature, pen lift.
  const variants = [
    [0.76, 0.94, 0.18, 0.104, 0.8, 0.6, 'loop'],
    [0.81, 0.8, 0.14, 0.015, 0.69, 0.66, 'cross'],
    [1.01, 1.1, -0.04, 0.018, 0.9, 0.04, 'line'],
    [0.55, 0.76, 0.29, 0.135, 0.55, 0.72, 'swirl'],
    [0.82, 0.88, 0.05, 0.034, 0.93, 0.35, 'sweep'],
    [0.91, 0.7, -0.16, 0.145, 0.55, 0.8, 'tail'],
    [0.67, 0.91, 0.12, 0.038, 0.47, 0.71, 'oval'],
    [0.81, 1.2, 0.09, 0.093, 0.88, 0.32, 'cross'],
    [0.64, 0.86, 0.27, 0.15, 0.68, 0.82, 'loop'],
    [0.62, 0.81, -0.12, 0.018, 0.88, 0.41, 'tail'],
    [0.9, 0.77, 0.24, 0.062, 0.61, 0.41, 'line'],
    [0.59, 1.01, 0.36, 0.076, 0.67, 0.95, 'swirl'],
  ]
  const [body, pitch, lean, slope, gap, pace, terminal] = variants[style]
  const form =
    o.mode === 'auto'
      ? [
          'short',
          'pair',
          'full',
          'initial',
          'full',
          'short',
          'pair',
          'short',
          'full',
          'initial',
          'pair',
          'short',
        ][style]
      : o.mode
  const cap = (letter) => ({ ...letter, char: letter.char.toUpperCase() })
  const bodyLetters = form === 'short' ? fam.slice(0, Math.floor(2.5 + rand() * 2 + o.clarity / 37)) : fam
  const letters = bodyLetters.map((l, i) => (i === 0 || /[-'’]/.test(bodyLetters[i - 1].char) ? cap(l) : l))
  const text =
    form === 'initial' && init.length
      ? (last ? [...init, fam[0]] : [fam[0], ...init]).map(cap)
      : form === 'pair'
        ? [...init.map(cap), ...letters]
        : letters
  const prefix = form === 'pair' ? init.length : 0
  const width = (0.6 + o.spread * 0.008) * pitch * (1 + jitter() * 0.09)
  const skew = Math.tan((o.slant * Math.PI) / 180) + lean + jitter() * 0.083
  const rise = slope + jitter() * 0.055
  const tempo = keep(pace + (68 - o.clarity) * 0.013, 0, 1.1)
  const paths = []
  let x = 0,
    base = 0
  const gentle = jitter() * 0.019
  function line(d, dx = 0, dy = 0, sx = 1, sy = 1, weight = 1, link = false) {
    const local = jitter() * 0.056,
      tilt = skew + jitter() * 0.075
    plot(d, (pts) => {
      const p = pts.map(({ x: u, y: v }) => {
        const yy = dy + v * sy + local * u
        const xx = dx + u * sx + yy * tilt
        return [xx, -yy - rise * xx + gentle * xx * Math.sin(xx * 0.019)]
      })
      const prev = paths.at(-1),
        start = p[0]
      if (link && prev) {
        const from = prev.p.at(-1),
          vx = start[0] - from[0],
          vy = start[1] - from[1],
          length = Math.hypot(vx, vy)
        if (length < 35 && vx > -19) {
          const before = prev.p.at(-Math.min(prev.p.length, 4)),
            after = p[Math.min(3, p.length - 1)]
          const endDir = Math.atan2(from[1] - before[1], from[0] - before[0])
          const startDir = Math.atan2(after[1] - start[1], after[0] - start[0])
          const d = Math.min(length * 0.46, 9)
          const out = [from[0] + d * Math.cos(endDir), from[1] + d * Math.sin(endDir)]
          const into = [start[0] - d * Math.cos(startDir), start[1] - d * Math.sin(startDir)]
          for (let j = 1; j < length; j++) {
            const t = j / length,
              u = 1 - t
            prev.p.push([
              u ** 3 * from[0] + 3 * u * u * t * out[0] + 3 * u * t * t * into[0] + t ** 3 * start[0],
              u ** 3 * from[1] + 3 * u * u * t * out[1] + 3 * u * t * t * into[1] + t ** 3 * start[1],
            ])
          }
          prev.p.push(...p)
          link = false
          return
        }
      }
      link = false
      paths.push({ p, weight })
    })
  }
  const capitalSize = 0.95 + 0.26 * rand(),
    bodyHeight = body * (0.93 + rand() * 0.21)
  for (const [i, letter] of text.entries()) {
    const l = letter.char
    const big = l === l.toUpperCase() && !/[’'-]/.test(l)
    const fast = !big && rand() < tempo * 0.94
    const block = big
      ? (([1, 4, 5, 7, 9, 10, 11].includes(style) || (gen > 0 && rand() > 0.6)) && looped[l]) || upper[l]
      : (fast && hasty[l]) || lower[l]
    const [advance, d] = block
    const accents = accentsFor(letter, big, advance)
    const sx = width * (big ? capitalSize : 1) * (0.87 + 0.22 * rand())
    const sy = big
      ? capitalSize * (i < prefix ? 0.63 + 0.3 * rand() : 1)
      : bodyHeight * (0.83 + rand() * 0.33) * (1 - (tempo * 0.21 * i) / text.length)
    const scrawl = !big && !accents.length && !/[’'-]/.test(l) && i > prefix + 1 && rand() < tempo * 0.43
    base = base * 0.63 + jitter() * (big ? 4 : 2 + 3 * tempo)
    const sketch = rand() < 0.52 ? 'M0 5 Q15 34 8 10 Q5 -3 19 5' : 'M0 5 L9 21 L7 4 Q14 16 19 5'
    for (const [stroke, ox, oy] of accents) line(stroke, x + ox * sx, base + oy * sy, sx, sy, 0.87)
    const shape = l === 'i' && (letter.accents?.length || letter.raw === 'ı') ? d.split(' M')[0] : d
    line(
      scrawl ? sketch : shape,
      x,
      base,
      sx,
      sy,
      big ? 1.06 : 1,
      !big && !accents.length && !/[’'-]/.test(l),
    )
    x += sx * (scrawl ? 19 : advance) * (big && i < text.length - 1 ? gap : 1)
  }
  const end = o.ending === 'auto' ? terminal : o.ending
  const L = Math.max(65, x),
    e = (43 + rand() * 43) * (0.65 + o.spread * 0.007)
  const left = L * (0.05 + rand() * 0.28),
    h = 10 + rand() * 15
  // A quick return stroke starts from the actual exit of the last letter.
  const exit = paths.at(-1).p.at(-1)
  function finish(path, weight = 0.85, link = true) {
    const px = exit[0] - 5 * skew,
      py = -exit[1] - exit[0] * rise
    line('M0 0 ' + path, px, py, 1, 1, weight, link)
  }
  if (end === 'loop') {
    finish(
      'C' +
        [e * 0.36, 22, e * 0.92, 28, e * 0.72, 12].join(' ') +
        ' Q' +
        [e * 0.54, -5, -L + left, -h].join(' ') +
        ' C' +
        [-L - 10, -h - 4, -L * 0.42, -h + 6, e * 1.52, -9].join(' '),
      0.86,
    )
  } else if (end === 'line') {
    line('M' + -7 + ' -21 Q' + [L * 0.56, -7, L + e * 1.23, -4].join(' '), 0, 0, 1, 1, 0.85)
  } else if (end === 'sweep') {
    finish('Q' + [e, 83, e * 0.63, 37].join(' ') + ' T' + [-L * 0.7, -h].join(' '), 0.86)
  } else if (end === 'oval') {
    finish(
      'C' +
        [e * 1.35, 74, -L + 12, 63, -L - 5, 19].join(' ') +
        ' S' +
        [-L * 0.12, -11, e * 1.31, 9].join(' '),
      0.86,
    )
  } else if (end === 'swirl') {
    finish(
      'C' +
        [e * 0.82, 42, e * 1.39, 28, -L * 0.63, -7].join(' ') +
        ' S' +
        [e * 1.1, -15, e * 1.15, -7].join(' ') +
        ' Q' +
        [e * 0.5, -12, e * 0.74, -26].join(' '),
      0.91,
    )
  } else if (end === 'cross') {
    finish(
      'C' +
        [e, 42, e * 0.55, 43, -L * 0.44, 18].join(' ') +
        ' Q' +
        [-L * 1.21, -0.5, -L * 1.06, -14].join(' ') +
        ' Q' +
        [-L * 0.95, -21, 1.12 * e, 1].join(' '),
      0.8,
    )
  } else if (end === 'tail') {
    finish(
      'C' +
        [e, 92, e * 0.7, 50, e * 0.29, 0].join(' ') +
        ' S' +
        [-L * 0.39, -65, -L * 0.24, -39].join(' ') +
        ' Q' +
        [-L * 0.1, -14, e * 1.38, 1].join(' '),
      0.89,
    )
  }
  for (const s of paths) {
    let dx = 0,
      dy = 0,
      t = 0
    const p = s.p,
      phase = rand() * 6.28
    for (let i = 0; i < p.length; i++) {
      const [a, b] = p[i]
      if (i) t += Math.hypot(a - p[i - 1][0], b - p[i - 1][1])
      dx = 0.83 * dx + jitter() * 0.12
      dy = 0.85 * dy + jitter() * 0.115
      p[i] = [a + 0.48 * Math.sin(t * 0.071 + phase) + dx, b + 0.44 * Math.sin(t * 0.092 + phase) + dy]
    }
  }
  return ballpoint(paths, o, res, rand)
}
export function cleanPicture(img, cut, color) {
  const s = Math.min(1, 2000 / Math.max(img.width, img.height))
  const c = board(img.width * s, img.height * s),
    ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0, c.width, c.height)
  const pix = ctx.getImageData(0, 0, c.width, c.height),
    a = pix.data
  const rgb =
    color &&
    color
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16))
  for (let i = 0; i < a.length; i += 4) {
    const k = keep((255 - Math.min(a[i], a[i + 1], a[i + 2]) - cut) / Math.max(30, 170 - cut), 0, 1)
    a[i + 3] *= k
    for (let j = 0; j < 3; j++)
      a[i + j] = rgb ? rgb[j] : Math.max(0, 255 - (255 - a[i + j]) / Math.max(0.1, k))
  }
  ctx.putImageData(pix, 0, 0)
  return tight(c)
}
export function picture(canvas) {
  return { url: canvas.toDataURL(), ratio: canvas.height / canvas.width }
}
export function label(text, color = '#202a3a') {
  const c = board(4, 4),
    ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.font = '56px Arial'
  c.width = ctx.measureText(text).width + 14
  c.height = 86
  ctx.font = '56px Arial'
  ctx.fillStyle = color
  ctx.fillText(text, 7, 60)
  return picture(c)
}
