import { tr } from '../locale.cjs'
import React, { useEffect } from 'react'
import { X, Check, ChevronDown, LoaderCircle } from 'lucide-react'
import { colors } from './ink'
export function Button({ icon: Icon, children, className = '', tip, ...props }) {
  return (
    <button
      type="button"
      className={'btn ' + className + (!children ? ' icon' : '')}
      title={tip}
      aria-label={tip}
      {...props}
    >
      {Icon && <Icon />}
      {children}
    </button>
  )
}
export function Slider({ title, value, min = 0, max = 100, unit = '%', onChange, step = 1, onEnd }) {
  return (
    <label className="slider">
      <span>
        {title}
        <b>
          {value}
          {unit}
        </b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
        onPointerUp={onEnd}
        onKeyUp={onEnd}
        style={{ '--progress': (100 * (value - min)) / (max - min) + '%' }}
      />
    </label>
  )
}
export function Select({ value, onChange, options, label }) {
  return (
    <div className="select">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {Object.entries(options).map(([v, n]) => (
          <option key={v} value={v}>
            {n}
          </option>
        ))}
      </select>
      <ChevronDown />
    </div>
  )
}
export function Palette({ color, change }) {
  return (
    <div className="palette">
      {colors.map((c, i) => (
        <button
          type="button"
          key={c}
          title={
            [tr('Синий'), tr('Тёмно-синий'), tr('Голубой'), tr('Фиолетовый'), tr('Чёрный'), tr('Зелёный')][i]
          }
          onClick={() => change(c)}
          className={color === c ? 'chosen' : ''}
          style={{ '--swatch': c }}
        >
          {color === c && <Check />}
        </button>
      ))}
      <label
        title={tr('Другой цвет')}
        style={{ '--swatch': colors.includes(color) ? '' : color }}
        className={!colors.includes(color) ? 'chosen' : ''}
      >
        <input
          aria-label={tr('Другой цвет')}
          type="color"
          value={color}
          onChange={(e) => change(e.target.value)}
        />
      </label>
    </div>
  )
}
export function Dialog({ title, children, onClose, small = false }) {
  useEffect(() => {
    const el = document.activeElement
    const key = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose?.()
      }
      if (e.key === 'Tab') {
        const fs = [...document.querySelectorAll('.dialog :is(button,input,select):not([disabled])')]
        if (!fs.includes(document.activeElement)) {
          e.preventDefault()
          fs[0]?.focus()
        } else if (e.shiftKey && document.activeElement === fs[0]) {
          e.preventDefault()
          fs.at(-1)?.focus()
        } else if (!e.shiftKey && document.activeElement === fs.at(-1)) {
          e.preventDefault()
          fs[0]?.focus()
        }
      }
    }
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('keydown', key)
      el?.focus()
    }
  }, [])
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <section
        className={'dialog ' + (small ? 'small' : '')}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="row">
          <h2>{title}</h2>
          <i />
          {onClose && <Button tip={tr('Закрыть')} icon={X} onClick={onClose} />}
        </div>
        {children}
      </section>
    </div>
  )
}
export function Wait({ children }) {
  return (
    <div className="veil wait">
      <div>
        <LoaderCircle />
        {children}
      </div>
    </div>
  )
}
export function checkError(e) {
  return String(e.message || e)
    .replace(/.*?Error: /g, '')
    .slice(0, 200)
}
