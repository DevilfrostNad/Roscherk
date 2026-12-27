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
import { fileImage } from './documents'
const sample = 'Соколов Андрей Михайлович'
const modes = [
  ['auto', 'По ФИО', Type],
  ['draw', 'От руки', PenLine],
  ['photo', 'Из фото', ImagePlus],
]
const cleanName = (s) => s.trim().replace(/\s+/g, ' ')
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
        <h3>Нарисуйте подпись</h3>
        <i />
        <Button icon={Undo2} disabled={empty} onClick={() => undo(false)}>
          Отменить
        </Button>
        <Button icon={Eraser} disabled={empty} onClick={() => undo(true)}>
          Очистить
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
        {empty && <span>Рисуйте мышью, пальцем или стилусом</span>}
      </div>
      <p>Цвет и толщина применяются к новым штрихам.</p>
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
      notify('Выберите файл PNG или JPG')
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
        <h3>Подпись на светлом фоне</h3>
        <i />
        {img && (
          <Button onClick={() => file.current.click()} icon={Upload}>
            Заменить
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
            alt={result ? 'Подпись без фона' : 'Уменьшите порог удаления фона'}
          />
        ) : (
          <>
            <ImagePlus />
            <h3>Выберите фото или перетащите сюда</h3>
            <span>JPG или PNG</span>
          </>
        )}
      </button>
      <Slider title="Удаление фона" value={threshold} max={155} unit="" onChange={cut} />
      <label className="check">
        <input type="checkbox" checked={tint} onChange={() => recolor(!tint)} /> Использовать выбранный цвет
        чернил
      </label>
      <p>Для лучшего результата обрежьте фото до области с подписью.</p>
    </div>
  )
}
export default function Create({ store, useSign, download, notify }) {
  const [zoom, expand] = state(false)
  const [mode, modeTo] = state('auto'),
    [name, nameTo] = state(sample),
    [o, change] = state(defaults),
    [gen, reroll] = state(0),
    [choice, pick] = state(0),
    [manual, setManual] = state(null)
  const [query, setQuery] = state(sample),
    [settings, apply] = state(o)
  const auto = mode === 'auto',
    valid = /^[а-яёa-z\s.'’\-]+$/i.test(query) && /[а-яёa-z]/i.test(query)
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
        ? Array.from({ length: 12 }, (_, n) => generate(query, n, gen, settings, 720).toDataURL())
        : [],
    [query, gen, settings, auto],
  )
  const pending = auto && (query !== cleanName(name) || settings !== o)
  const sign = useMemo(() => {
    const art = auto
      ? gallery.length
        ? picture(generate(query, choice, gen, settings, 1650))
        : null
      : manual
    return art
      ? { ...art, name: cleanName(name) || (mode === 'photo' ? 'Из фото' : 'От руки'), kind: mode }
      : null
  }, [manual, gallery, choice, name])
  const update = (k, v) => change({ ...o, [k]: v })
  const style = (title, key, min, max, unit) => (
    <Slider title={title} min={min} max={max} unit={unit} value={o[key]} onChange={(v) => update(key, v)} />
  )
  return (
    <div className="make">
      <main className="choices">
        <div className="row makeTitle">
          <h1>Новая подпись</h1>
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
                  if (name === sample) nameTo('')
                }}
              >
                {n}
              </Button>
            ))}
          </div>
        </div>
        <div className="nameBox">
          <label htmlFor="fio">
            {auto ? 'Фамилия, имя, отчество' : 'Название подписи'}
            {auto && name === sample && <small>Пример</small>}
          </label>
          <div className="field user">
            <UserRound />
            <input
              id="fio"
              value={name}
              onFocus={(e) => {
                if (name === sample) e.target.select()
              }}
              maxLength={90}
              onChange={(e) => nameTo(e.target.value)}
              placeholder={auto ? 'Введите ФИО' : 'Например, Иванов А. С.'}
            />
          </div>
        </div>
        {auto ? (
          <>
            <div className="row variants">
              <h3>Варианты подписи</h3>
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
                Другие варианты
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
                    aria-label={'Вариант ' + (n + 1)}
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
                <h3>{query ? 'Используйте буквы кириллицы или латиницы' : 'Введите фамилию или ФИО'}</h3>
                <p>Здесь появятся варианты подписи</p>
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
          <h3>Ваша подпись</h3>
          <i />
          <Button
            tip="Скачать PNG"
            icon={Download}
            disabled={!sign || pending}
            onClick={() => download(sign)}
          />
        </div>
        <button
          type="button"
          className="preview ruled inspect"
          title="Увеличить подпись"
          disabled={!sign}
          onClick={() => expand(true)}
        >
          {sign ? (
            <>
              <img src={sign.url} alt="Предпросмотр подписи" />
              <Maximize2 />
            </>
          ) : (
            <PenLine />
          )}
        </button>
        {zoom && sign && (
          <Dialog title="Подпись на белом фоне" onClose={() => expand(false)}>
            <div className="paperSample">
              <img src={sign.url} alt={sign.name} />
            </div>
            <div className="row">
              <i />
              <Button icon={Download} className="outline" onClick={() => download(sign)}>
                Скачать PNG
              </Button>
              <Button className="primary" onClick={() => expand(false)}>
                Готово
              </Button>
            </div>
          </Dialog>
        )}
        <div className="row settingsTitle">
          <SlidersHorizontal />
          <h3>Настройки</h3>
          <i />
          <Button icon={RotateCcw} tip="Сбросить настройки" onClick={() => change(defaults)} />
        </div>
        <div className="controls">
          <div>
            <label>Цвет чернил</label>
            <Palette color={o.color} change={(v) => update('color', v)} />
          </div>
          {mode !== 'photo' && style('Толщина линии', 'pressure', 5, 100)}
          {auto && (
            <>
              {style('Наклон букв', 'slant', -15, 45, '°')}
              {style('Размашистость', 'spread', 0, 100)}
              {style('Читаемость', 'clarity', 0, 100)}
              <div className="opt">
                <label>Состав</label>
                <Select
                  label="Состав"
                  value={o.mode}
                  onChange={(v) => update('mode', v)}
                  options={{
                    auto: 'Разный',
                    full: 'Фамилия',
                    short: 'Часть фамилии',
                    initial: 'Инициалы',
                    pair: 'Инициалы и фамилия',
                  }}
                />
              </div>
              <div className="opt">
                <label>Росчерк</label>
                <Select
                  label="Росчерк"
                  value={o.ending}
                  onChange={(v) => update('ending', v)}
                  options={{
                    auto: 'Разный',
                    loop: 'Петля',
                    sweep: 'Взмах',
                    line: 'Подчёркивание',
                    oval: 'Овал',
                    none: 'Без росчерка',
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
            Сохранить в библиотеку
          </Button>
          <Button
            disabled={!sign || pending}
            className="outline"
            icon={FilePlus2}
            onClick={() => useSign(sign)}
          >
            Вставить в документ
          </Button>
        </div>
      </aside>
    </div>
  )
}
