import { current, tr } from '../locale.cjs'
import React, { useState as state, useRef, useEffect, useMemo } from 'react'
import {
  Check,
  RefreshCw,
  Download,
  SlidersHorizontal,
  PenLine,
  ImagePlus,
  Type,
  FilePlus2,
  BookmarkPlus,
  RotateCcw,
  Undo2,
  Eraser,
  Upload,
  UserRound,
  Maximize2,
} from 'lucide-react'
import { Button, Slider, Select, Palette, Dialog } from './ui'
import { generate, defaults, picture, tight, cleanPicture } from './ink'
import { parseName, normalizeName } from './names'
import { fileImage } from './documents'
const cleanName = normalizeName
function Draw({ change, o }) {
  const ref = useRef(),
    last = useRef(),
    stack = useRef([]),
    velocity = useRef(0),
    [empty, setEmpty] = state(true)
  const update = () => {
    const out = tight(ref.current)
    change(out ? picture(out) : null)
    setEmpty(!out)
  }
  const undo = (clear) => {
    const c = ref.current,
      ctx = c.getContext('2d', { willReadFrequently: true })
    if (clear) {
      ctx.clearRect(0, 0, c.width, c.height)
      stack.current = []
    } else if (stack.current.length) ctx.putImageData(stack.current.pop(), 0, 0)
    update()
  }
  const point = (e) => {
    const c = ref.current,
      r = c.getBoundingClientRect()
    return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height]
  }
  const stroke = (e) => {
    if (!last.current) return
    const c = ref.current,
      ctx = c.getContext('2d', { willReadFrequently: true }),
      [x, y] = point(e)
    const dist = Math.hypot(x - last.current[0], y - last.current[1])
    velocity.current = 0.72 * velocity.current + 0.28 * dist
    const force =
      e.pointerType === 'pen'
        ? Math.max(0.15, e.pressure) * 1.65
        : 1.13 - Math.min(0.58, velocity.current / 52)
    ctx.lineWidth = (1.35 + o.pressure * 0.054) * force
    ctx.globalAlpha = 0.6 + force * 0.23
    ctx.lineJoin = ctx.lineCap = 'round'
    ctx.strokeStyle = o.color
    ctx.beginPath()
    ctx.moveTo(...last.current)
    ctx.lineTo(x + 0.001, y + 0.001)
    ctx.stroke()
    last.current = [x, y]
  }
  return (
    <div className="manual">
      <div className="row">
        <h3>{tr('Нарисуйте подпись')}</h3>
        <i />
        <Button icon={Undo2} disabled={empty} onClick={() => undo(false)}>
          {tr('Отменить')}
        </Button>
        <Button icon={Eraser} disabled={empty} onClick={() => undo(true)}>
          {tr('Очистить')}
        </Button>
      </div>
      <div className="drawing ruled">
        <canvas
          width="1700"
          height="760"
          ref={ref}
          onPointerDown={(e) => {
            if (e.button) return
            const c = ref.current
            c.setPointerCapture(e.pointerId)
            stack.current.push(
              c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height),
            )
            if (stack.current.length > 15) stack.current.shift()
            velocity.current = 0
            last.current = point(e)
            stroke(e)
            setEmpty(false)
          }}
          onPointerMove={stroke}
          onLostPointerCapture={() => {
            last.current = null
            update()
          }}
        />
        {empty && <span>{tr('Рисуйте мышью, пальцем или стилусом')}</span>}
      </div>
      <p>{tr('Цвет и толщина применяются к новым штрихам.')}</p>
    </div>
  )
}
function Photo({ change, o, notify }) {
  const file = useRef(),
    [img, set] = state(null),
    [threshold, cut] = state(38),
    [tint, recolor] = state(false)
  const read = async (f) => {
    if (!f) return
    try {
      set(await fileImage(f))
    } catch {
      notify(tr('Выберите файл PNG или JPG'))
    }
  }
  const result = useMemo(
    () => img && cleanPicture(img, threshold, tint ? o.color : null),
    [img, threshold, tint, o.color],
  )
  useEffect(() => change(result ? picture(result) : null), [result])
  return (
    <div className="manual">
      <div className="row">
        <h3>{tr('Подпись на светлом фоне')}</h3>
        <i />
        {img && (
          <Button onClick={() => file.current.click()} icon={Upload}>
            {tr('Заменить')}
          </Button>
        )}
      </div>
      <input
        type="file"
        accept=".jpg,.jpeg,.png"
        hidden
        ref={file}
        onChange={(e) => {
          read(e.target.files[0])
          e.target.value = ''
        }}
      />
      <button
        className="photo"
        onClick={() => file.current.click()}
        onDrop={(e) => {
          e.preventDefault()
          e.stopPropagation()
          read(e.dataTransfer.files[0])
        }}
      >
        {img ? (
          <img
            src={img.src.startsWith('blob:') ? result?.toDataURL() : img.src}
            alt={result ? tr('Подпись без фона') : tr('Уменьшите порог удаления фона')}
          />
        ) : (
          <>
            <ImagePlus />
            <h3>{tr('Выберите фото или перетащите сюда')}</h3>
            <span>{tr('JPG или PNG')}</span>
          </>
        )}
      </button>
      <Slider title={tr('Удаление фона')} value={threshold} max={155} unit="" onChange={cut} />
      <label className="check">
        <input type="checkbox" checked={tint} onChange={() => recolor(!tint)} />{' '}
        {tr('Использовать выбранный цвет чернил')}
      </label>
      <p>{tr('Для лучшего результата обрежьте фото до области с подписью.')}</p>
    </div>
  )
}
export default function Create({ store, useSign, download, notify }) {
  const sample = tr('Соколов Андрей Михайлович')
  const modes = [
    ['auto', tr('По ФИО'), Type],
    ['draw', tr('От руки'), PenLine],
    ['photo', tr('Из фото'), ImagePlus],
  ]
  const [inputName, nameTo] = state(null)
  const name = inputName ?? sample
  const defaultOrder = current() === 'ru' ? 'first' : 'last'
  const [order, orderTo] = state(null)
  const actualOrder = order || defaultOrder
  const [zoom, expand] = state(false)
  const [mode, modeTo] = state('auto'),
    [o, change] = state(defaults),
    [gen, reroll] = state(0),
    [choice, pick] = state(0),
    [manual, setManual] = state(null)
  const [query, setQuery] = state(sample),
    [settings, apply] = state(o)
  const auto = mode === 'auto',
    valid = !!parseName(query, actualOrder)
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(cleanName(name))
      apply(o)
    }, 110)
    return () => clearTimeout(t)
  }, [o, name])
  const gallery = useMemo(
    () =>
      auto && valid
        ? Array.from({ length: 12 }, (_, n) =>
            generate(query, n, gen, { ...settings, order: actualOrder }, 720).toDataURL(),
          )
        : [],
    [query, gen, settings, auto, actualOrder],
  )
  const pending = auto && (query !== cleanName(name) || settings !== o)
  const sign = useMemo(() => {
    const art = auto
      ? gallery.length
        ? picture(generate(query, choice, gen, { ...settings, order: actualOrder }, 1650))
        : null
      : manual
    return art
      ? { ...art, name: cleanName(name) || (mode === 'photo' ? tr('Из фото') : tr('От руки')), kind: mode }
      : null
  }, [manual, gallery, choice, name, mode, current()])
  const update = (k, v) => change({ ...o, [k]: v })
  const style = (title, key, min, max, unit) => (
    <Slider title={title} min={min} max={max} unit={unit} value={o[key]} onChange={(v) => update(key, v)} />
  )
  return (
    <div className="make">
      <main className="choices">
        <div className="row makeTitle">
          <h1>{tr('Новая подпись')}</h1>
          <i />
          <div className="seg">
            {modes.map(([id, n, I]) => (
              <Button
                key={id}
                icon={I}
                className={mode === id ? 'active' : ''}
                onClick={() => {
                  if (mode === id) return
                  modeTo(id)
                  setManual(null)
                  if (inputName === null) nameTo('')
                }}
              >
                {n}
              </Button>
            ))}
          </div>
        </div>
        <div className="nameBox">
          <label htmlFor="fio">
            {auto ? tr('Полное имя') : tr('Название подписи')}
            {auto && inputName === null && <small>{tr('Пример')}</small>}
          </label>
          <div className="field user">
            <UserRound />
            <input
              id="fio"
              value={name}
              onFocus={(e) => {
                if (inputName === null) e.target.select()
              }}
              maxLength={90}
              onChange={(e) => {
                if (order === null) orderTo(defaultOrder)
                nameTo(e.target.value)
              }}
              placeholder={auto ? tr('Введите ФИО') : tr('Например, Иванов А. С.')}
              autoComplete="off"
              spellCheck={false}
            />
            {auto && (
              <div className="orderPick">
                <Select
                  label={tr('Порядок имени и фамилии')}
                  value={actualOrder}
                  onChange={(v) => {
                    orderTo(v)
                    if (inputName === null)
                      nameTo(name.split(' ').slice(1).concat(name.split(' ')[0]).join(' '))
                  }}
                  options={{ last: tr('Сначала имя'), first: tr('Сначала фамилия') }}
                />
              </div>
            )}
          </div>
        </div>
        {auto ? (
          <>
            <div className="row variants">
              <h3>{tr('Варианты подписи')}</h3>
              <span className="count">12</span>
              <i />
              <Button
                className="blue"
                icon={RefreshCw}
                disabled={!valid}
                onClick={() => {
                  reroll(gen + 1)
                  pick(0)
                }}
              >
                {tr('Другие варианты')}
              </Button>
            </div>
            {valid ? (
              <div className="grid">
                {gallery.map((url, n) => (
                  <button
                    type="button"
                    className={'variant ' + (n === choice ? 'selected' : '')}
                    key={n}
                    aria-pressed={choice === n}
                    aria-label={tr('Вариант ') + (n + 1)}
                    onClick={() => pick(n)}
                  >
                    <img draggable="false" alt="" src={url} />
                    <span>{String(n + 1).padStart(2, '0')}</span>
                    {n === choice && (
                      <b>
                        <Check />
                      </b>
                    )}
                  </button>
                ))}
              </div>
            ) : (
              <div className="empty smallEmpty">
                <PenLine />
                <h3>
                  {query ? tr('Используйте буквы кириллицы или латиницы') : tr('Введите фамилию или ФИО')}
                </h3>
                <p>{tr('Здесь появятся варианты подписи')}</p>
              </div>
            )}
          </>
        ) : mode === 'draw' ? (
          <Draw o={o} change={setManual} />
        ) : (
          <Photo o={o} notify={notify} change={setManual} />
        )}
      </main>
      <aside className="config panel">
        <div className="row">
          <h3>{tr('Ваша подпись')}</h3>
          <i />
          <Button
            tip={tr('Скачать PNG')}
            icon={Download}
            disabled={!sign || pending}
            onClick={() => download(sign)}
          />
        </div>
        <button
          type="button"
          className="preview ruled inspect"
          title={tr('Увеличить подпись')}
          disabled={!sign}
          onClick={() => expand(true)}
        >
          {sign ? (
            <>
              <img src={sign.url} alt={tr('Предпросмотр подписи')} />
              <Maximize2 />
            </>
          ) : (
            <PenLine />
          )}
        </button>
        {zoom && sign && (
          <Dialog title={tr('Подпись на белом фоне')} onClose={() => expand(false)}>
            <div className="paperSample">
              <img src={sign.url} alt={sign.name} />
            </div>
            <div className="row">
              <i />
              <Button icon={Download} className="outline" onClick={() => download(sign)}>
                {tr('Скачать PNG')}
              </Button>
              <Button className="primary" onClick={() => expand(false)}>
                {tr('Готово')}
              </Button>
            </div>
          </Dialog>
        )}
        <div className="row settingsTitle">
          <SlidersHorizontal />
          <h3>{tr('Настройки')}</h3>
          <i />
          <Button icon={RotateCcw} tip={tr('Сбросить настройки')} onClick={() => change(defaults)} />
        </div>
        <div className="controls">
          <div>
            <label>{tr('Цвет чернил')}</label>
            <Palette color={o.color} change={(v) => update('color', v)} />
          </div>
          {mode !== 'photo' && style(tr('Толщина линии'), 'pressure', 5, 100)}
          {auto && (
            <>
              {style(tr('Наклон букв'), 'slant', -15, 45, '°')}
              {style(tr('Размашистость'), 'spread', 0, 100)}
              {style(tr('Читаемость'), 'clarity', 0, 100)}
              <div className="opt">
                <label>{tr('Состав')}</label>
                <Select
                  label={tr('Состав')}
                  value={o.mode}
                  onChange={(v) => update('mode', v)}
                  options={{
                    auto: tr('Разный'),
                    full: tr('Фамилия'),
                    short: tr('Часть фамилии'),
                    initial: tr('Инициалы'),
                    pair: tr('Инициалы и фамилия'),
                  }}
                />
              </div>
              <div className="opt">
                <label>{current() === 'ru' ? 'Росчерк' : 'Flourish'}</label>
                <Select
                  label={current() === 'ru' ? 'Росчерк' : 'Flourish'}
                  value={o.ending}
                  onChange={(v) => update('ending', v)}
                  options={{
                    auto: tr('Разный'),
                    loop: tr('Петля'),
                    sweep: tr('Взмах'),
                    line: tr('Подчёркивание'),
                    oval: tr('Овал'),
                    none: tr('Без росчерка'),
                  }}
                />
              </div>
            </>
          )}
        </div>
        <div className="actions">
          <Button
            disabled={!sign || pending}
            className="primary"
            icon={BookmarkPlus}
            onClick={() => store(sign)}
          >
            {tr('Сохранить в библиотеку')}
          </Button>
          <Button
            disabled={!sign || pending}
            className="outline"
            icon={FilePlus2}
            onClick={() => useSign(sign)}
          >
            {tr('Вставить в документ')}
          </Button>
        </div>
      </aside>
    </div>
  )
}
