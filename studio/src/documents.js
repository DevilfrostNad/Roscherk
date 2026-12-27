import { tr } from '../locale.cjs'
import { board, imageOf, keep } from './ink'
import { PDFDocument, degrees } from 'pdf-lib'
import * as pdfjs from 'pdfjs-dist'
import { sheetInfo, editable } from './ooxml'
import JSZip from 'jszip'
const url = (d) => new URL(d, location.href).href
pdfjs.GlobalWorkerOptions.workerSrc = url('worker.mjs')
const convert = (bytes, from, to) => window.studio.convert(bytes, from, to)
export const uid = () => crypto.randomUUID()
export const baseName = (s) =>
  s
    .replace(/\.[^.]*$/, '')
    .replace(/[<>:"/\\|?*]/g, '-')
    .slice(0, 125)
export const dataBytes = (src) => Uint8Array.fromBase64(src.split(',')[1])
export const toBlob = (canvas, mime = 'image/png') =>
  new Promise((res, rej) =>
    canvas.toBlob(
      async (b) =>
        b
          ? res(new Uint8Array(await b.arrayBuffer()))
          : rej(Error(tr('Недостаточно памяти для изображения'))),
      mime,
      0.975,
    ),
  )
export const save = (name, bytes) => window.studio.save(name, bytes)
export const extOf = (name) => name.split('.').pop().toLowerCase()
export async function fileImage(file) {
  const url = URL.createObjectURL(file)
  try {
    return await imageOf(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}
const loadPdf = (data) =>
  pdfjs.getDocument({
    data: data.slice(),
    standardFontDataUrl: url('standard_fonts/'),
    cMapUrl: url('cmaps/'),
    cMapPacked: true,
    wasmUrl: url('wasm/'),
    iccUrl: url('iccs/'),
    isEvalSupported: false,
    useWorkerFetch: true,
    enableXfa: false,
  }).promise
export async function loadDoc(file) {
  const ext = extOf(file.name)
  if (!['pdf', 'docx', 'doc', 'xlsx', 'xls', 'png', 'jpg', 'jpeg'].includes(ext))
    throw Error(tr('Формат файла не поддерживается'))
  if (file.size > 150 * 1024 * 1024) throw Error(tr('Выберите файл меньше 150 МБ'))
  let data = new Uint8Array(await file.arrayBuffer()),
    source,
    img,
    sheets
  if (['png', 'jpg', 'jpeg'].includes(ext)) {
    img = await fileImage(file)
    const { width: w, height: h } = img
    if (w * h > 50000000 || Math.max(w, h) > 24000)
      throw Error(tr('Выберите изображение до 50 Мп и 24 000 пикселей по стороне'))
    const tmp = board(w, h)
    tmp.getContext('2d').drawImage(img, 0, 0)
    const doc = await PDFDocument.create()
    const art = await doc.embedPng(await toBlob(tmp))
    const scale = Math.min(0.75, 14400 / Math.max(w, h))
    doc.addPage([w * scale, h * scale]).drawImage(art, { x: 0, y: 0, width: w * scale, height: h * scale })
    data = await doc.save()
  } else if (ext !== 'pdf') {
    const fmt = ext.startsWith('doc') ? 'docx' : 'xlsx'
    source = ext === fmt ? data : await convert(data, ext, fmt)
    if (fmt === 'xlsx') sheets = await sheetInfo(source)
    data = await convert(source, fmt, 'pdf')
  }
  let pdf
  try {
    pdf = await loadPdf(data)
  } catch (e) {
    throw Error(
      e.name === 'PasswordException'
        ? tr('Файл защищён паролем. Откройте копию без пароля.')
        : tr('Не удалось прочитать PDF'),
    )
  }
  if (sheets) {
    if (pdf.numPages !== sheets.length)
      throw Error(tr('Не удалось сопоставить страницы с листами. Откройте печатную версию PDF.'))
    if (sheets.some((s) => s.hidden)) {
      const clean = await PDFDocument.load(data)
      for (let n = sheets.length - 1; n >= 0; n--) if (sheets[n].hidden) clean.removePage(n)
      sheets = sheets.filter((s) => !s.hidden)
      if (!sheets.length) throw Error(tr('Нет видимых листов'))
      data = await clean.save()
      await pdf.loadingTask.destroy()
      pdf = await loadPdf(data)
    }
  }
  const formats = [
    'pdf',
    ...(img
      ? ['png', 'jpg']
      : source
        ? [sheets ? 'xlsx' : 'docx', ...(['doc', 'xls'].includes(ext) ? [ext] : [])]
        : []),
  ]
  const fields = await pdf.getFieldObjects().catch(() => null)
  const signed =
    Object.values(fields || {})
      .flat()
      .some((f) => f.type === 'signature') || /\/ByteRange\s*\[/.test(new TextDecoder('latin1').decode(data))
  return {
    id: uid(),
    ext,
    name: file.name,
    source,
    data,
    pdf,
    img,
    sheets,
    formats,
    count: pdf.numPages,
    signed,
    marks: [],
    past: [],
    future: [],
    page: 0,
    saved: [],
    views: {},
  }
}
export async function view(doc, k) {
  if (!doc.views[k]) doc.views[k] = (await doc.pdf.getPage(k + 1)).getViewport({ scale: 1 })
  return doc.views[k]
}
export function clampMark(m, v) {
  const ratio = v.width / v.height,
    t = (m.angle * Math.PI) / 180
  const c = Math.abs(Math.cos(t)),
    s = Math.abs(Math.sin(t))
  const fw = c + s * m.ratio,
    fh = (s + c * m.ratio) * ratio
  const w = Math.min(Math.max(0.004, m.w), 1 / fw, 1 / fh)
  return {
    ...m,
    w,
    x: keep(m.x, (w * fw) / 2, 1 - (w * fw) / 2),
    y: keep(m.y, (w * fh) / 2, 1 - (w * fh) / 2),
  }
}
async function overlay(m, v) {
  const i = await imageOf(m.url),
    t = (m.angle * Math.PI) / 180
  const c = Math.abs(Math.cos(t)),
    s = Math.abs(Math.sin(t))
  const w = m.w * v.width,
    h = w * m.ratio
  const width = w * c + h * s,
    height = w * s + h * c
  const left = m.x * v.width - width / 2,
    top = m.y * v.height - height / 2
  let bytes = dataBytes(m.url)
  if (m.angle || m.opacity < 100) {
    const b = board(i.width * c + i.height * s, i.width * s + i.height * c),
      ctx = b.getContext('2d')
    ctx.translate(b.width / 2, b.height / 2)
    ctx.rotate(t)
    ctx.globalAlpha = m.opacity / 100
    ctx.drawImage(i, -i.width / 2, -i.height / 2)
    bytes = await toBlob(b)
  }
  return { page: m.page, left, top, width, height, bytes }
}
export async function renderCopy(doc, fmt) {
  const layers = []
  for (const m of doc.marks) layers.push(await overlay(m, await view(doc, m.page)))
  if (fmt === 'pdf') {
    const pdf = await PDFDocument.load(doc.data, { updateMetadata: false })
    const seen = new Map()
    for (let j = 0; j < layers.length; j++) {
      const a = layers[j],
        v = await view(doc, a.page),
        m = doc.marks[j]
      const key = m.angle + ' ' + m.opacity + ' ' + m.url
      if (!seen.has(key)) seen.set(key, await pdf.embedPng(a.bytes))
      const [x, y] = v.convertToPdfPoint(a.left, a.top + a.height)
      pdf.getPage(a.page).drawImage(seen.get(key), {
        x,
        y,
        width: a.width / v.userUnit,
        height: a.height / v.userUnit,
        rotate: degrees(v.rotation),
      })
    }
    return pdf.save({ updateFieldAppearances: false })
  }
  if (doc.img) {
    const c = board(doc.img.width, doc.img.height),
      ctx = c.getContext('2d')
    if (fmt === 'jpg') {
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, c.width, c.height)
    }
    ctx.drawImage(doc.img, 0, 0)
    for (const m of doc.marks) {
      const art = await imageOf(m.url),
        w = c.width * m.w,
        h = w * m.ratio
      ctx.save()
      ctx.translate(c.width * m.x, c.height * m.y)
      ctx.rotate((m.angle * Math.PI) / 180)
      ctx.globalAlpha = m.opacity / 100
      ctx.drawImage(art, -w / 2, -h / 2, w, h)
      ctx.restore()
    }
    return toBlob(c, fmt === 'jpg' ? 'image/jpeg' : 'image/png')
  }
  const bytes = await editable(doc, layers)
  return fmt.length === 3 ? convert(bytes, fmt + 'x', fmt) : bytes
}
export async function exportMany(docs, fmt) {
  const pack = docs.length > 1 ? new JSZip() : null
  for (const doc of docs) {
    const name = baseName(doc.name) + tr(' — с подписью.') + fmt
    const data = await renderCopy(doc, fmt)
    if (!pack) return save(name, data)
    let key = name,
      n = 2
    while (pack.file(key)) key = n++ + ' ' + name
    pack.file(key, data)
  }
  return save(tr('Документы с подписями.zip'), await pack.generateAsync({ type: 'uint8array' }))
}
export async function findFields(doc) {
  const found = []
  for (let k = 0; k < doc.count; k++) {
    const pg = await doc.pdf.getPage(k + 1),
      v = await view(doc, k)
    const { items } = await pg.getTextContent()
    const add = (x, y, w) => {
      const p = {
        page: k,
        x: keep(x / v.width, 0.05, 0.95),
        y: keep(y / v.height, 0.025, 0.975),
        w: keep(w / v.width, 0.06, 0.42),
      }
      if (!found.some((t) => t.page === k && Math.abs(t.y - p.y) < 0.022 && Math.abs(t.x - p.x) < 0.12))
        found.push(p)
    }
    for (const a of await pg.getAnnotations())
      if (a.fieldType === 'Sig') {
        const [x, y, r, b] = v.convertToViewportRectangle(a.rect)
        add((x + r) / 2, (y + b) / 2, Math.abs(x - r))
      }
    for (let n = 0; n < items.length; n++) {
      const it = items[n]
      if (
        !/(?:^|[^\p{L}])(?:подпись|signature|firma|assinatura|unterschrift|handtekening|podpis|imza|semnătură)(?!\p{L})/iu.test(
          it.str,
        )
      )
        continue
      const [x, y] = v.convertToViewportPoint(it.transform[4], it.transform[5])
      const blank = [it, ...items.slice(Math.max(0, n - 3), n + 4)].find(
        (t) => /_{3,}/.test(t.str) && Math.abs(t.transform[5] - it.transform[5]) < 15,
      )
      if (blank) {
        const match = blank.str.match(/_{3,}/),
          [left, top] = v.convertToViewportPoint(blank.transform[4], blank.transform[5])
        const step = blank.width / blank.str.length,
          span = match[0].length * step
        add(left + step * match.index + span / 2, top - 10, span * 0.84)
      } else add(x + it.width + 60 > v.width ? x - 54 : x + it.width + 58, y - 9, 94)
    }
  }
  return found
}
