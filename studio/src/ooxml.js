import { tr } from '../locale.cjs'
import Zip from 'jszip'
const off = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const base = 'http://schemas.openxmlformats.org/drawingml/2006/'
const pack = 'http://schemas.openxmlformats.org/package/2006/relationships'
const ns =
  'xmlns:r="' +
  off +
  '" xmlns:a="' +
  base +
  'main" xmlns:pic="' +
  base +
  'picture" xmlns:wp="' +
  base +
  'wordprocessingDrawing" xmlns:xdr="' +
  base +
  'spreadsheetDrawing" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
const xml = (s) => {
  const d = new DOMParser().parseFromString(s, 'application/xml')
  if (d.querySelector('parsererror') || d.doctype) throw Error(tr('Повреждённая структура Office'))
  return d
}
const all = (d, k) => Array.from(d.getElementsByTagNameNS('*', k))
const item = (d, k) => all(d, k)[0]
const read = async (z, path) => xml(await z.file(path).async('string'))
const put = (z, path, d) => z.file(path, new XMLSerializer().serializeToString(d))
function add(d, tag, attributes) {
  const a = d.createElementNS(d.documentElement.namespaceURI, tag)
  for (const [k, v] of Object.entries(attributes)) a.setAttribute(k, v)
  d.documentElement.appendChild(a)
}
const relfile = (name) => name.replace(/([^/]+)$/, '_rels/$1.rels')
async function rels(z, file) {
  const p = relfile(file)
  return z.file(p) ? read(z, p) : xml('<Relationships xmlns="' + pack + '"/>')
}
function relation(d, id, type, target) {
  add(d, 'Relationship', { Id: id, Type: off + '/' + type, Target: target })
}
function linked(file, rels, id) {
  const rel = all(rels, 'Relationship').find((r) => r.getAttribute('Id') === id)
  if (!rel || rel.getAttribute('TargetMode') === 'External')
    throw Error(tr('Не удалось прочитать связь Office'))
  const url = new URL(rel.getAttribute('Target'), 'https://package.invalid/' + file)
  return decodeURIComponent(url.pathname.slice(1))
}
const norm = (v) =>
  v
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
async function paragraphAnchors(doc, body) {
  const ps = all(body, 'p').filter((p) => !p.closest('txbxContent'))
  const texts = ps.map((p) =>
    norm(
      all(p, 't')
        .map((t) => t.textContent)
        .join(''),
    ),
  )
  const anchors = [ps[0]]
  let start = 0
  for (let k = 1; k < doc.count; k++) {
    const content = await (await doc.pdf.getPage(k + 1)).getTextContent()
    const text = norm(content.items.map((t) => t.str || '').join(' '))
    let best = -1,
      score = 0,
      br = -1
    for (let i = start + 1; i < ps.length; i++) {
      const prev = ps[i - 1]
      if (
        br < 0 &&
        (all(prev, 'br').some((b) => b.getAttribute('w:type') === 'page') ||
          item(ps[i], 'pageBreakBefore') ||
          item(prev, 'sectPr'))
      )
        br = i
      const key = texts[i].slice(0, 38)
      const pos = key ? text.indexOf(key) : -1
      if (pos < 0) continue
      let points = Math.min(key.length, 10) * 3 - Math.min(pos, 300) * 0.14
      if (br === i) points += 55
      if (texts[i + 1] && text.includes(key + texts[i + 1].slice(0, 15))) points += 12
      if (points > score) {
        best = i
        score = points
      }
    }
    if (best < 0) best = br
    if (best >= 0) {
      anchors[k] = ps[best]
      start = best
    }
  }
  return anchors
}
function picture(id, rid, w, h, p) {
  return (
    '<' +
    p +
    ':pic><' +
    p +
    ':nvPicPr><' +
    p +
    ':cNvPr id="' +
    id +
    '" name="Ink ' +
    id +
    '"/><' +
    p +
    ':cNvPicPr><a:picLocks noChangeAspect="1"/></' +
    p +
    ':cNvPicPr></' +
    p +
    ':nvPicPr><' +
    p +
    ':blipFill><a:blip r:embed="' +
    rid +
    '"/><a:stretch><a:fillRect/></a:stretch></' +
    p +
    ':blipFill><' +
    p +
    ':spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' +
    w +
    '" cy="' +
    h +
    '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></' +
    p +
    ':spPr></' +
    p +
    ':pic>'
  )
}
function wordNode(id, r, x, y, w, h) {
  return xml(
    '<w:r ' +
      ns +
      '><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="' +
      (251658240 + id) +
      '" behindDoc="0" locked="0" layoutInCell="0" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>' +
      x +
      '</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>' +
      y +
      '</wp:posOffset></wp:positionV><wp:extent cx="' +
      w +
      '" cy="' +
      h +
      '"/><wp:wrapNone/><wp:docPr id="' +
      id +
      '" name="Ink ' +
      id +
      '"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="' +
      base +
      'picture">' +
      picture(id, r, w, h, 'pic') +
      '</a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>',
  ).documentElement
}
function excelNode(id, r, x, y, w, h) {
  return xml(
    '<xdr:absoluteAnchor ' +
      ns +
      '><xdr:pos x="' +
      x +
      '" y="' +
      y +
      '"/><xdr:ext cx="' +
      w +
      '" cy="' +
      h +
      '"/>' +
      picture(id, r, w, h, 'xdr').replace('<a:off x="0" y="0"', '<a:off x="' + x + '" y="' + y + '"') +
      '<xdr:clientData/></xdr:absoluteAnchor>',
  ).documentElement
}
async function sheets(z) {
  const file = 'xl/workbook.xml',
    wb = await read(z, file),
    r = await rels(z, file)
  return all(wb, 'sheet').map((s) => ({
    path: linked(file, r, s.getAttributeNS(off, 'id')),
    hidden: ['hidden', 'veryHidden'].includes(s.getAttribute('state')),
    name: s.getAttribute('name'),
  }))
}
export async function sheetInfo(bytes) {
  return sheets(await Zip.loadAsync(bytes))
}
async function drawing(z, types, file) {
  const sheet = await read(z, file),
    r = await rels(z, file),
    node = item(sheet, 'drawing')
  if (node) {
    const path = linked(file, r, node.getAttributeNS(off, 'id'))
    return [path, await read(z, path)]
  }
  const key = 'ink' + crypto.randomUUID().replaceAll('-', ''),
    path = 'xl/drawings/' + key + '.xml'
  relation(r, key, 'drawing', '../drawings/' + key + '.xml')
  const el = sheet.createElementNS(sheet.documentElement.namespaceURI, 'drawing')
  el.setAttributeNS(off, 'r:id', key)
  sheet.documentElement.insertBefore(
    el,
    Array.from(sheet.documentElement.children).find((e) =>
      [
        'legacyDrawing',
        'legacyDrawingHF',
        'picture',
        'oleObjects',
        'controls',
        'webPublishItems',
        'tableParts',
        'extLst',
      ].includes(e.localName),
    ) || null,
  )
  put(z, file, sheet)
  put(z, relfile(file), r)
  add(types, 'Override', {
    PartName: '/' + path,
    ContentType: 'application/vnd.openxmlformats-officedocument.drawing+xml',
  })
  return [path, xml('<xdr:wsDr ' + ns + '/>')]
}
export async function editable(doc, overlays) {
  const z = await Zip.loadAsync(doc.source),
    types = await read(z, '[Content_Types].xml')
  if (!all(types, 'Default').some((i) => i.getAttribute('Extension') === 'png'))
    add(types, 'Default', { Extension: 'png', ContentType: 'image/png' })
  const word = !doc.sheets,
    file = 'word/document.xml',
    body = word && (await read(z, file))
  const anchors = word && (await paragraphAnchors(doc, body))
  let id = 100000 + Math.floor(Math.random() * 500000)
  for (const page of new Set(overlays.map((m) => m.page))) {
    const [path, tree] = word ? [file, body] : await drawing(z, types, doc.sheets[page].path)
    const r = await rels(z, path)
    for (const a of overlays.filter((m) => m.page === page)) {
      const key = 'ink' + crypto.randomUUID().replaceAll('-', '')
      const png = 'media/' + key + '.png'
      z.file((word ? 'word/' : 'xl/') + png, a.bytes)
      relation(r, key, 'image', (word ? '' : '../') + png)
      const xywh = [a.left, a.top, a.width, a.height].map((n) => Math.max(0, Math.round(n * 12700)))
      if (word) {
        if (!anchors[page])
          throw Error(tr('Не найден абзац для привязки на странице ') + (page + 1) + tr('. Сохраните PDF.'))
        const p = anchors[page]
        p.insertBefore(
          wordNode(++id, key, ...xywh),
          Array.from(p.children).find((e) => e.localName !== 'pPr') || null,
        )
      } else tree.documentElement.appendChild(excelNode(++id, key, ...xywh))
    }
    put(z, path, tree)
    put(z, relfile(path), r)
  }
  put(z, '[Content_Types].xml', types)
  return z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
