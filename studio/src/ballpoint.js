// Lay ink along the centreline. Optical density adds at crossovers. Each
// contact patch has two slightly different rails and a lighter rolling core.
const keep = (v, a, b) => Math.max(a, Math.min(v, b))
const pi = Math.PI
const norm = Math.hypot
export function ballpoint(paths, o, res, rand) {
  const flat = paths.flatMap((s) => s.p)
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity
  for (const [x, y] of flat) {
    x0 = Math.min(x, x0)
    x1 = Math.max(x, x1)
    y0 = Math.min(y, y0)
    y1 = Math.max(y, y1)
  }
  const span = x1 - x0
  const scale = res / Math.max(1, span, (y1 - y0) * 1.24)
  const pad = Math.ceil(res * 0.024)
  const c = document.createElement('canvas')
  c.width = Math.ceil(span * scale) + pad * 2
  c.height = Math.ceil((y1 - y0) * scale) + pad * 2
  const ctx = c.getContext('2d')
  const W = c.width,
    H = c.height,
    ink = new Float32Array(W * H)
  const [red, green, blue] = o.color
    .slice(1)
    .match(/../g)
    .map((s) => parseInt(s, 16))
  const unit = (0.00235 + o.pressure * 0.000091) * Math.pow(keep(span / 230, 0.52, 1.9), -0.22)
  const rad = Math.max(0.56, (unit * res) / 2)
  function trace(cx, cy, r, deposit, dx, dy, phase) {
    const xmin = Math.max(0, Math.floor(cx - r)),
      xmax = Math.min(W - 1, Math.ceil(cx + r))
    const ymin = Math.max(0, Math.floor(cy - r)),
      ymax = Math.min(H - 1, Math.ceil(cy + r))
    const shift = 0.19 * Math.sin(phase) + 0.1
    const inv = 1 / r
    for (let y = ymin; y <= ymax; y++)
      for (let x = xmin; x <= xmax; x++) {
        const a = (x - cx) * inv,
          b = (y - cy) * inv,
          r2 = a * a + b * b
        if (r2 >= 1) continue
        const rail = a * dy - b * dx
        const v = (rail - shift) * 6.8
        const density = (0.83 - 0.34 / (1 + v * v) + 0.19 * rail) * Math.min(1, (1 - r2) * 4.5)
        ink[y * W + x] += density * deposit
      }
  }
  for (const { p, weight } of paths) {
    const n = p.length
    if (n < 2) continue
    let dist = 0,
      wet = 0.92,
      phase = rand() * 6.28,
      turn = 0
    let vx = 0,
      vy = 0
    const trail = new Float32Array(n)
    for (let i = 1; i < n; i++) trail[i] = trail[i - 1] + norm(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])
    const total = trail[n - 1]
    for (let i = 1; i < n; i++) {
      let x = p[i - 1][0],
        y = p[i - 1][1],
        dx = p[i][0] - x,
        dy = p[i][1] - y
      const len = norm(dx, dy)
      if (len < 0.002) continue
      const ux = dx / len,
        uy = dy / len
      turn = turn * 0.7 + 0.3 * Math.min(1, (1 - vx * ux - vy * uy) * 9)
      vx = ux
      vy = uy
      const count = Math.ceil((len * scale) / Math.max(0.55, rad * 0.3)),
        step = len / count
      const push =
        weight *
        (0.92 +
          0.24 * uy +
          0.23 * turn +
          0.115 * Math.sin(trail[i] * 0.095 + phase) +
          0.09 * Math.cos(trail[i] * 0.041 - phase))
      for (let j = 0; j < count; j++) {
        dist = trail[i - 1] + step * (j + 0.5)
        const t = dist / total,
          fade = Math.min(
            1,
            0.17 + dist / Math.min(9, total * 0.28),
            0.06 + (total - dist) / Math.min(20, total * 0.33),
          )
        const pressure = keep(push * (0.92 + 0.08 * Math.sin(t * pi)), 0.19, 1.6)
        wet = 0.91 * wet + 0.09 * (0.99 + 0.81 * (rand() - 0.5))
        const r = rad * (0.62 + 0.42 * pressure) * (0.41 + 0.59 * Math.sqrt(fade)) * (0.96 + 0.08 * rand())
        const dose = ((step * scale) / r) * 1.56 * Math.pow(pressure, 1.25) * wet * fade
        const a = phase + dist * 0.071
        trace(
          pad + (x - x0 + ux * (j + 0.5) * step) * scale,
          pad + (y - y0 + uy * (j + 0.5) * step) * scale,
          r,
          dose,
          ux,
          uy,
          a,
        )
      }
    }
  }
  const pix = ctx.createImageData(W, H),
    a = pix.data
  for (let k = 0; k < ink.length; k++) {
    if (ink[k] === 0) continue
    const fiber = 0.73 + rand() * 0.48 + (rand() - 0.5) * 0.24
    const z = ink[k] * fiber * (rand() < 0.008 ? 0.28 : 1)
    const opacity = 1 - Math.exp(-z)
    const saturation = 1.16 - 0.32 * Math.tanh(z * 0.5) + (rand() - 0.5) * 0.11
    a[k * 4] = red * saturation
    a[k * 4 + 1] = green * saturation
    a[k * 4 + 2] = blue * saturation
    a[k * 4 + 3] = 255 * opacity
  }
  ctx.putImageData(pix, 0, 0)
  return c
}
