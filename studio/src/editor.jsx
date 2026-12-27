import { current as activeLanguage, tr } from '../locale.cjs'
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  X,
  Copy,
  Trash2,
  Undo2,
  Redo2,
  Maximize,
  Minus,
  Plus,
  ChevronRight,
  ChevronLeft,
  Download,
  FileText,
  CalendarDays,
  Type,
  UserRound,
  ScanSearch,
  Layers3,
  Files,
  LayoutTemplate,
  BookmarkPlus,
  Check,
  MousePointer2,
  RotateCw,
} from 'lucide-react'
import { view, uid, clampMark, exportMany, findFields } from './documents'
import { label, keep } from './ink'
import { Button, Slider, Select, Dialog } from './ui'
import './editor.css'

function Page({ doc, zoom, changeZoom, select, id, add, change, selectPage, notify }) {
  const frame = useRef(),
    paper = useRef(),
    art = useRef(),
    motion = useRef()
  const [size, resize] = useState(null),
    [v, viewport] = useState(null),
    [ghost, preview] = useState(null),
    [focus, ready] = useState(false)
  const k = doc.page
  useLayoutEffect(() => {
    const obs = new ResizeObserver(([e]) => resize(e.contentRect))
    obs.observe(frame.current)
    return () => obs.disconnect()
  }, [])
  useEffect(() => {
    let ok = true
    ready(false)
    viewport(null)
    view(doc, k)
      .then((x) => {
        if (ok) viewport(x)
      })
      .catch(() => notify(tr('Не удалось показать страницу')))
    frame.current.scrollTo(0, 0)
    return () => {
      ok = false
    }
  }, [doc.id, k])
  const scale =
    size && v
      ? zoom
        ? zoom / 100
        : Math.min((size.width - 54) / v.width, (size.height - 46) / v.height, 4)
      : 0
  const width = v && v.width * scale,
    height = v && v.height * scale
  useEffect(() => {
    if (!width || !v) return
    let ok = true,
      task
    const render = async () => {
      const page = await doc.pdf.getPage(k + 1)
      if (!ok || !art.current) return
      const ratio = Math.min(2.2, Math.sqrt(15000000 / (width * height)), 12000 / Math.max(width, height))
      const port = page.getViewport({ scale: scale * ratio })
      const canvas = art.current
      canvas.width = Math.ceil(port.width)
      canvas.height = Math.ceil(port.height)
      task = page.render({ canvas, viewport: port, background: '#fff' })
      await task.promise
      if (ok) ready(true)
    }
    render().catch((e) => {
      if (ok) {
        console.error(e)
        notify(tr('Ошибка показа страницы'))
      }
    })
    return () => {
      ok = false
      task?.cancel()
    }
  }, [v, width, doc.id, k])
  const point = (e) => {
    const r = paper.current.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }
  }
  const start = (e, m, type) => {
    if (e.button) return
    e.stopPropagation()
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    select(m.id)
    const { x, y } = point(e),
      dx = (x - m.x) * width,
      dy = (y - m.y) * height
    motion.current = { m, x, y, type, d: Math.hypot(dx, dy), a: Math.atan2(dy, dx) }
  }
  const move = (e) => {
    if (!motion.current) return
    const { m, x, y, type, d, a } = motion.current,
      cur = point(e),
      dx = (cur.x - m.x) * width,
      dy = (cur.y - m.y) * height
    let patch = { x: m.x + cur.x - x, y: m.y + cur.y - y }
    if (type === 'scale') patch = { w: (m.w * Math.hypot(dx, dy)) / Math.max(1, d) }
    if (type === 'rotate')
      patch = {
        angle: Math.round(((m.angle + ((Math.atan2(dy, dx) - a) * 180) / Math.PI + 540) % 360) - 180),
      }
    motion.current.next = clampMark({ ...m, ...patch }, v)
    preview(motion.current.next)
  }
  const stop = () => {
    if (motion.current?.next) change(motion.current.next)
    motion.current = null
    preview(null)
  }
  return (
    <div className="view">
      <div className="paperFrame" ref={frame} onPointerDown={() => select(null)}>
        {!!width && (
          <div
            className="paper"
            ref={paper}
            style={{ width, height }}
            onPointerMove={move}
            onPointerUp={stop}
            onPointerCancel={stop}
            onDrop={(e) => {
              const type = e.dataTransfer.getData('application/x-roscherk')
              if (type) {
                e.preventDefault()
                e.stopPropagation()
                add(type, point(e))
              }
            }}
            onDragOver={(e) => e.preventDefault()}
          >
            <canvas ref={art} style={{ opacity: focus ? 1 : 0 }} />
            {doc.marks
              .filter((m) => m.page === k)
              .map((mark) => {
                const m = ghost?.id === mark.id ? ghost : mark
                return (
                  <div
                    key={m.id}
                    className={'mark ' + (m.id === id ? 'picked' : '')}
                    title={m.name}
                    onPointerDown={(e) => start(e, m, 'move')}
                    style={{
                      width: width * m.w,
                      height: width * m.w * m.ratio,
                      left: width * m.x,
                      top: height * m.y,
                      transform: 'translate(-50%, -50%) rotate(' + m.angle + 'deg)',
                    }}
                  >
                    <img alt={m.name} draggable={false} src={m.url} style={{ opacity: m.opacity / 100 }} />
                    {m.id === id && (
                      <>
                        <span
                          className="resize"
                          title={tr('Изменить размер')}
                          onPointerDown={(e) => start(e, m, 'scale')}
                        />
                        <span
                          className="rotate"
                          title={tr('Повернуть')}
                          onPointerDown={(e) => start(e, m, 'rotate')}
                        >
                          <RotateCw />
                        </span>
                      </>
                    )}
                  </div>
                )
              })}
          </div>
        )}
      </div>
      <div className="pageTools">
        <Button tip={tr('Назад')} icon={ChevronLeft} disabled={!k} onClick={() => selectPage(k - 1)} />
        <select aria-label={tr('Страница')} value={k} onChange={(e) => selectPage(+e.target.value)}>
          {Array.from({ length: doc.count }, (_, i) => (
            <option value={i} key={i}>
              {doc.sheets?.[i].name || i + 1}
            </option>
          ))}
        </select>
        <span>
          {tr('из')} {doc.count}
        </span>
        <Button
          tip={tr('Вперёд')}
          icon={ChevronRight}
          disabled={k === doc.count - 1}
          onClick={() => selectPage(k + 1)}
        />
        <span className="sep" />
        <Button
          tip={tr('Уменьшить')}
          icon={Minus}
          onClick={() => changeZoom(Math.max(1, Math.round(scale * 80)))}
        />
        <b>{Math.round(scale * 100)}%</b>
        <Button
          tip={tr('Увеличить')}
          icon={Plus}
          onClick={() => changeZoom(Math.min(600, Math.round(scale * 125)))}
        />
        <Button tip={tr('Показать целиком')} icon={Maximize} onClick={() => changeZoom(0)} />
      </div>
    </div>
  )
}
function Export({ doc, docs, close, run }) {
  const [batch, toggle] = useState(false),
    [format, choose] = useState('pdf')
  const targets = batch ? docs : [doc]
  const fmts = doc.formats.filter((f) => targets.every((d) => d.formats.includes(f)))
  const unmarked = targets.filter((t) => !t.marks.length).length
  return (
    <Dialog title={tr('Сохранить копию')} onClose={close}>
      <div className="form">
        {docs.length > 1 && (
          <Select
            label={tr('Файлы для сохранения')}
            value={batch ? 'batch' : 'one'}
            options={{ one: tr('Текущий документ'), batch: tr('Все документы в ZIP (') + docs.length + ')' }}
            onChange={(v) => {
              toggle(v === 'batch')
              choose('pdf')
            }}
          />
        )}
        <h3 className="truncate">{batch ? tr('Архив ZIP') : doc.name}</h3>
        <div className="row">
          {fmts.map((f) => (
            <Button key={f} className={format === f ? 'soft active' : 'outline'} onClick={() => choose(f)}>
              {f.toUpperCase()}
            </Button>
          ))}
        </div>
        <p>
          {format === 'pdf'
            ? tr('Положение подписей соответствует предпросмотру.')
            : format.startsWith('doc')
              ? tr(
                  'Подпись привязывается к абзацу на странице. При изменении разметки она может сместиться. Проверьте копию в Word.',
                )
              : format.startsWith('xls')
                ? tr(
                    'Подпись вставляется как рисунок на листе. Проверьте положение и область печати в Excel.',
                  )
                : tr('Вы получите изображение исходного размера с подписью.')}
        </p>
        {['xls', 'doc'].includes(format) && (
          <p className="danger">
            {tr('Преобразование в старый формат может изменить оформление и содержимое.')}
          </p>
        )}
        {targets.some((t) => t.signed) && (
          <p className="danger">
            {tr(
              'В PDF обнаружены поля подписи. Пересохранение может нарушить действительность цифровой подписи.',
            )}
          </p>
        )}
        {!!unmarked && (
          <p className="note">
            {tr('Без отметок осталось документов —')} {unmarked}
            {tr('. Добавьте отметки перед сохранением.')}
          </p>
        )}
        <Button
          disabled={!!unmarked}
          className="primary"
          icon={Download}
          onClick={() => run(targets, format)}
        >
          {tr('Сохранить')} {batch ? 'ZIP' : format.toUpperCase()}
        </Button>
      </div>
    </Dialog>
  )
}
function Props({ m, change, del, copy, repeat }) {
  const [draft, set] = useState(null)
  const cur = draft || m
  const param = (title, k, min, max, unit = '%', fac = 1) => (
    <Slider
      {...{ title, min, max, unit }}
      value={Math.round(cur[k] * fac)}
      onChange={(n) => {
        const val = { ...cur, [k]: n / fac }
        set(val)
        change(val, true)
      }}
      onEnd={() => {
        if (draft) change(draft)
        set(null)
      }}
    />
  )
  return (
    <div className="props">
      <div className="row">
        <h3>{tr('Положение')}</h3>
        <i />
        <Button icon={Copy} tip={tr('Дублировать')} onClick={copy} />
        <Button icon={Trash2} tip={tr('Удалить')} onClick={del} />
      </div>
      {param(tr('Ширина'), 'w', 1, 100, '%', 100)}
      {param(tr('Поворот'), 'angle', -180, 180, '°')}
      {param(tr('Непрозрачность'), 'opacity', 10, 100)}
      <Button icon={Layers3} className="outline full" onClick={() => repeat(false)}>
        {tr('На все страницы')}
      </Button>
    </div>
  )
}
export default function Editor({
  docs,
  update,
  current,
  select,
  choice,
  choose,
  lib,
  edit,
  notify,
  busy,
  intent,
  intend,
  create,
}) {
  const doc = docs.find((d) => d.id === current) || docs[0]
  const [id, pick] = useState(null),
    [zoom, changeZoom] = useState(0),
    [modal, dialog] = useState(null),
    [text, type] = useState(''),
    [draft, preview] = useState(null)
  const k = doc.page
  const selected = doc.marks.find((m) => m.id === id && m.page === k)
  const art = choice || lib.list[0]
  const list = choice
    ? [choice, ...lib.list.filter((s) => s.id !== choice.id && s.url !== choice.url)]
    : lib.list
  const close = () => dialog(null)
  const patch = (obj) => update((ds) => ds.map((d) => (d.id === doc.id ? { ...d, ...obj } : d)))
  const fields = (d, marks) => ({ marks, past: [...d.past, d.marks].slice(-45), future: [] })
  const commit = (marks) => {
    patch(fields(doc, marks))
    preview(null)
  }
  const history = (back) => {
    const from = back ? 'past' : 'future',
      to = back ? 'future' : 'past'
    const marks = doc[from].at(-1)
    if (!marks) return
    patch({ marks, [from]: doc[from].slice(0, -1), [to]: [...doc[to], doc.marks] })
    pick(null)
    preview(null)
  }
  const page = (n) => {
    patch({ page: n })
    pick(null)
    preview(null)
  }
  const jump = (m) => {
    patch({ page: m.page })
    pick(m.id)
    preview(null)
  }
  const change = (m, tmp = false) => {
    const next = clampMark(m, doc.views[k])
    if (tmp) preview(next)
    else commit(doc.marks.map((t) => (t.id === m.id ? next : t)))
  }
  const del = () => {
    if (selected) {
      commit(doc.marks.filter((t) => t.id !== id))
      pick(null)
    }
  }
  const copy = () => {
    if (selected) {
      const m = clampMark(
        { ...selected, id: uid(), group: undefined, x: selected.x + 0.035, y: selected.y + 0.06 },
        doc.views[k],
      )
      commit([...doc.marks, m])
      pick(m.id)
    }
  }
  const make = (sign, pos, v) =>
    clampMark(
      {
        ...sign,
        id: uid(),
        page: k,
        w: Math.min(0.33, 116 / v.width),
        angle: 0,
        opacity: 100,
        x: 0.5,
        y: 0.48 + (doc.marks.filter((m) => m.page === k).length % 4) * 0.09,
        ...pos,
      },
      v,
    )
  const add = async (what, pos) => {
    const v = await view(doc, k)
    let item
    if (typeof what === 'string' && what.startsWith('sign')) item = list[+what.slice(4)]
    else if (typeof what === 'object') item = what
    else {
      const t =
        what === 'today'
          ? new Date().toLocaleDateString(
              activeLanguage() === 'ru'
                ? 'ru-RU'
                : /^en-/i.test(navigator.language)
                  ? navigator.language
                  : 'en-GB',
              { year: 'numeric', month: activeLanguage() === 'ru' ? '2-digit' : 'short', day: '2-digit' },
            )
          : what === 'name'
            ? art?.name
            : text.trim()
      if (t) {
        const a = label(t)
        item = { ...a, name: t, kind: 'label', w: Math.min(0.75, 16 / (v.width * a.ratio)) }
      }
    }
    if (!item) {
      notify(tr('Сначала создайте подпись'))
      return
    }
    if (item.kind !== 'label') choose(item)
    const m = make(item, { ...(item.w ? { w: item.w } : {}), ...pos }, v)
    commit([...doc.marks, m])
    pick(m.id)
  }
  useEffect(() => {
    if (intent) {
      add(intent)
      intend(null)
    }
  }, [intent?.request])
  useEffect(() => {
    changeZoom(0)
    preview(null)
  }, [doc.id])
  const remove = (d) => {
    if (
      d.saved !== d.marks &&
      (d.saved.length || d.marks.length) &&
      !confirm(tr('Закрыть «') + d.name + tr('» без сохранения изменений?'))
    )
      return
    const other = docs.filter((t) => t !== d)
    update(other)
    if (d === doc) select(other[0]?.id || null)
    d.pdf.loadingTask.destroy().catch(() => {})
  }
  async function repeat() {
    if (doc.count === 1) {
      notify(tr('В документе одна страница'))
      return
    }
    const group = selected.group || uid()
    const marks = doc.marks.filter((m) => m.id !== id && m.group !== group)
    for (let p = 0; p < doc.count; p++)
      marks.push(clampMark({ ...selected, group, id: p === k ? id : uid(), page: p }, await view(doc, p)))
    commit(marks)
    notify(tr('Отметка добавлена на все страницы'))
  }
  const apply = async (pattern, toAll) => {
    if (!pattern.length) return
    const next = []
    let skipped = 0,
      added = 0
    for (const d of docs) {
      if (!toAll && d !== doc) {
        next.push(d)
        continue
      }
      const found = []
      for (const m of pattern) {
        if (m.page >= d.count) {
          skipped++
          continue
        }
        const v = await view(d, m.page)
        const placed = clampMark({ ...m, id: uid(), group: undefined }, v)
        const same = d.marks.some(
          (t) =>
            t.url === placed.url &&
            t.page === placed.page &&
            t.w === placed.w &&
            t.x === placed.x &&
            t.y === placed.y &&
            t.opacity === placed.opacity &&
            t.angle === placed.angle,
        )
        if (!same) {
          found.push(placed)
          added++
        }
      }
      if (!found.length) {
        next.push(d)
        continue
      }
      next.push({ ...d, ...fields(d, [...d.marks, ...found]) })
    }
    update(next)
    close()
    notify(
      skipped
        ? tr('Некоторых страниц нет. Пропущено отметок — ') + skipped
        : added
          ? tr('Проверьте расположение отметок')
          : tr('Эти отметки уже есть на документе'),
    )
  }
  const template = async () => {
    if (!text.trim()) return
    const t = { name: text.trim(), id: uid(), marks: doc.marks }
    if (await edit({ ...lib, templates: [t, ...lib.templates] })) {
      close()
      notify(tr('Шаблон сохранён'))
    }
  }
  const search = () =>
    busy(tr('Ищу поля для подписи…'), async () => {
      const loc = await findFields(doc)
      if (!loc.length) {
        notify(tr('Поля не найдены. Перетащите подпись на страницу вручную.'))
        return
      }
      const marks = loc.map((p) => make(art, p, doc.views[p.page]))
      if (!confirm(tr('Найдено мест для подписи — ') + marks.length + tr('. Разместить выбранную подпись?')))
        return
      commit([...doc.marks, ...marks])
      jump(marks[0])
      notify(tr('Проверьте положение подписей перед сохранением'))
    })
  const run = async (targets, format) =>
    busy(tr('Сохраняю копию…'), async () => {
      if (await exportMany(targets, format)) {
        update(docs.map((d) => (targets.includes(d) ? { ...d, saved: d.marks } : d)))
        close()
        notify(tr('Сохранено'))
      }
    })
  useEffect(() => {
    const key = (e) => {
      if (modal || document.querySelector('.veil') || e.target.matches('input,select,textarea')) return
      const mod = e.ctrlKey || e.metaKey
      if (mod && ['KeyZ', 'KeyS', 'KeyD', 'KeyY'].includes(e.code)) {
        e.preventDefault()
        if (e.code === 'KeyS') dialog('export')
        else if (e.code === 'KeyD') copy()
        else history(e.code === 'KeyZ' && !e.shiftKey)
      } else if (e.key === 'Escape') pick(null)
      else if (selected) {
        if (['Delete', 'Backspace'].includes(e.key)) del()
        if (e.key.startsWith('Arrow')) {
          e.preventDefault()
          const v = doc.views[k],
            step = e.shiftKey ? 10 : 1
          change({
            ...selected,
            x: selected.x + (step * ((e.key === 'ArrowRight') - (e.key === 'ArrowLeft'))) / v.width,
            y: selected.y + (step * ((e.key === 'ArrowDown') - (e.key === 'ArrowUp'))) / v.height,
          })
        }
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const drag = (e, type) => {
    e.dataTransfer.effectAllowed = 'copy'
    e.dataTransfer.setData('application/x-roscherk', type)
  }
  const openForm = (id, value = '') => {
    type(value)
    dialog(id)
  }
  const shown =
    draft && draft.id === id ? { ...doc, marks: doc.marks.map((t) => (t.id === id ? draft : t)) } : doc
  return (
    <div className="editor">
      <div className="filebar row">
        <FileText />
        <select value={doc.id} aria-label={tr('Открытые документы')} onChange={(e) => select(e.target.value)}>
          {docs.map((d, i) => (
            <option key={d.id} value={d.id}>
              {docs.length > 1 ? i + 1 + '. ' : ''}
              {d.name}
            </option>
          ))}
        </select>
        <Button tip={tr('Закрыть документ')} icon={X} onClick={() => remove(doc)} />
        <span className="sep" />
        <Button icon={Undo2} tip={tr('Отменить')} disabled={!doc.past.length} onClick={() => history(true)} />
        <Button
          icon={Redo2}
          tip={tr('Повторить')}
          disabled={!doc.future.length}
          onClick={() => history(false)}
        />
        <i />
        <Button icon={LayoutTemplate} onClick={() => dialog('templates')}>
          {tr('Шаблоны')}
        </Button>
        <Button className="primary" icon={Download} onClick={() => dialog('export')}>
          {tr('Экспорт')}
        </Button>
      </div>
      <div className="workspace">
        <aside className="left">
          <div className="row">
            <h3>{tr('Подписи')}</h3>
            <i />
            <Button tip={tr('Создать подпись')} icon={Plus} onClick={create} />
          </div>
          {!list.length ? (
            <Button className="soft full" icon={Plus} onClick={create}>
              {tr('Создать подпись')}
            </Button>
          ) : (
            <>
              <div className="sigList">
                {list.map((s, n) => (
                  <button
                    draggable
                    onDragStart={(e) => drag(e, 'sign' + n)}
                    key={s.id || 'temp'}
                    className={'sigPick ' + (s === art ? 'selected' : '')}
                    onClick={() => choose(s)}
                  >
                    <img draggable={false} src={s.url} />
                    <span className="truncate">{s.name}</span>
                    {s === art && <Check />}
                  </button>
                ))}
              </div>
              <Button className="soft full" icon={Plus} onClick={() => add(art)}>
                {tr('Вставить подпись')}
              </Button>
              <p>{tr('Или перетащите её на лист')}</p>
            </>
          )}
          <hr />
          <h3>{tr('Добавить')}</h3>
          <Button
            icon={CalendarDays}
            draggable
            onDragStart={(e) => drag(e, 'today')}
            onClick={() => add('today')}
          >
            {tr('Сегодняшняя дата')}
          </Button>
          <Button icon={UserRound} onClick={() => openForm('text', art?.name || '')}>
            {tr('Расшифровка')}
          </Button>
          <Button icon={Type} onClick={() => openForm('text')}>
            {tr('Свой текст')}
          </Button>
          <hr />
          <Button icon={ScanSearch} disabled={!art} onClick={search}>
            {tr('Найти поля подписи')}
          </Button>
        </aside>
        <Page
          key={doc.id + '-' + k}
          doc={shown}
          {...{ zoom, changeZoom, id, add, change, notify }}
          select={pick}
          selectPage={page}
        />
        <aside className="right">
          {selected ? (
            <Props
              key={id}
              m={selected}
              {...{ change, copy, del }}
              repeat={() => busy(tr('Размещаю…'), repeat)}
            />
          ) : (
            <div className="hint">
              <MousePointer2 />
              <p>{tr('Выберите отметку на листе, чтобы настроить размер и поворот.')}</p>
            </div>
          )}
          <hr />
          <div className="row">
            <h3>{tr('На документе')}</h3>
            <span className="count">{doc.marks.length}</span>
          </div>
          <div className="marks">
            {doc.marks.map((m, i) => (
              <button key={m.id} className={m.id === id ? 'selected' : ''} onClick={() => jump(m)}>
                <img src={m.url} />
                <span className="truncate">{m.name}</span>
                <b>{m.page + 1}</b>
              </button>
            ))}
            {!doc.marks.length && <p>{tr('Пока нет отметок')}</p>}
          </div>
          {!!doc.marks.length && (
            <>
              <hr />
              <Button className="outline full" icon={BookmarkPlus} onClick={() => openForm('template')}>
                {tr('Создать шаблон')}
              </Button>
            </>
          )}
          {docs.length > 1 && (
            <Button
              className="blue full"
              disabled={!doc.marks.length}
              icon={Files}
              onClick={() => {
                if (confirm(tr('Добавить отметки этого файла на те же страницы остальных документов?')))
                  busy(tr('Расставляю отметки…'), () => apply(doc.marks, true))
              }}
            >
              {tr('На все файлы')}
            </Button>
          )}
        </aside>
      </div>
      {modal === 'export' && <Export {...{ doc, docs, close, run }} />}
      {modal === 'templates' && (
        <Dialog title={tr('Шаблоны размещения')} onClose={close}>
          <div className="form">
            <p>
              {tr(
                'Шаблон хранит подписи, текст, даты и места на страницах. Перед применением проверьте дату и состав отметок.',
              )}
            </p>
            {!lib.templates.length && (
              <p className="note">
                {tr('Пока нет шаблонов. Разместите отметки на документе и сохраните их расположение.')}
              </p>
            )}
            {lib.templates.map((t) => (
              <div className="row template" key={t.id}>
                <b className="truncate">{t.name}</b>
                <i />
                <Button className="soft" onClick={() => busy(tr('Применяю…'), () => apply(t.marks, false))}>
                  {tr('Применить')}
                </Button>
                {docs.length > 1 && (
                  <Button
                    tip={tr('Применить ко всем файлам')}
                    icon={Files}
                    onClick={() => busy(tr('Применяю…'), () => apply(t.marks, true))}
                  />
                )}
                <Button
                  tip={tr('Удалить шаблон')}
                  icon={Trash2}
                  onClick={() => {
                    if (confirm(tr('Удалить шаблон?')))
                      edit({ ...lib, templates: lib.templates.filter((o) => o.id !== t.id) })
                  }}
                />
              </div>
            ))}
            <Button
              disabled={!doc.marks.length}
              className="primary"
              icon={Plus}
              onClick={() => openForm('template')}
            >
              {tr('Сохранить текущее размещение')}
            </Button>
          </div>
        </Dialog>
      )}
      {['text', 'template'].includes(modal) && (
        <Dialog
          title={modal === 'text' ? tr('Текст на документе') : tr('Сохранить шаблон')}
          onClose={close}
          small
        >
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault()
              if (!text.trim()) return
              if (modal === 'text') {
                add('text')
                close()
              } else template()
            }}
          >
            <input
              className="field"
              placeholder={modal === 'text' ? tr('Введите текст') : tr('Название шаблона')}
              autoFocus
              value={text}
              maxLength={100}
              onChange={(e) => type(e.target.value)}
            />
            <button className="btn primary" disabled={!text.trim()} type="submit">
              {modal === 'text' ? tr('Добавить') : tr('Сохранить')}
            </button>
          </form>
        </Dialog>
      )}
    </div>
  )
}
