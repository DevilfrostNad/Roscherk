import { setLocale, tr } from '../locale.cjs'
import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  FolderOpen,
  FolderPlus,
  Trash2,
  LockKeyhole,
  UnlockKeyhole,
  Files,
  Download,
  CircleHelp,
  Plus,
  Signature,
  FilePlus2,
  LibraryBig,
  Upload,
  Search,
} from 'lucide-react'
import '@fontsource-variable/manrope'
import './app.css'
import { Button, Dialog, Wait, checkError } from './ui'
import { dataBytes, baseName, loadDoc, uid, save } from './documents'
import Create from './create'
import Editor from './editor'
import { Preferences, LanguageButton } from './preferences'
function applyLanguage(prefs) {
  setLocale(prefs.language)
  document.documentElement.lang = prefs.language
  document.title = tr('Росчерк')
}
function Logo() {
  return (
    <div className="brand">
      <svg viewBox="0 0 42 42" fill="none">
        <rect width="42" height="42" rx="13" fill="#2855df" />
        <path
          d="M5 29Q12 28 20 12C24 4 25 9 20 17L11 31C8 36 23 19 24 20C26 21 20 28 23 27L30 21Q26 26 36 23"
          stroke="white"
          strokeWidth="2.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M13 33L33 28" stroke="white" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
      {tr('Росчерк')}
    </div>
  )
}
function Password({ locked, secure, unlock, persist, lock, close, prefs, configure }) {
  const [pass, p] = useState(''),
    [repeat, r] = useState(''),
    [err, msg] = useState(''),
    [waiting, busy] = useState(false)
  const act = async (e) => {
    e.preventDefault()
    busy(true)
    try {
      if (locked) {
        if (!pass) throw Error(tr('Введите пароль'))
        await unlock(pass)
      } else {
        if (pass.length < 8) throw Error(tr('Минимум 8 символов'))
        if (pass !== repeat) throw Error(tr('Пароли не совпадают'))
        await persist(pass)
        close()
      }
    } catch (e) {
      msg(checkError(e))
    } finally {
      busy(false)
    }
  }
  return (
    <Dialog
      title={locked ? tr('Библиотека заблокирована') : tr('Защита библиотеки')}
      onClose={locked ? null : close}
      small
    >
      <form onSubmit={act} className="form">
        {locked && (
          <select
            className="field"
            aria-label="Language / Язык"
            value={prefs.language}
            onChange={async (e) => {
              await configure({ choice: e.target.value })
              msg('')
            }}
          >
            <option value="ru">Русский</option>
            <option value="en">English</option>
          </select>
        )}
        <p>
          {locked
            ? tr('Введите пароль для доступа к подписям и шаблонам.')
            : secure
              ? tr('Библиотека зашифрована. Вы можете сменить пароль или заблокировать приложение.')
              : tr(
                  'Пароль зашифрует подписи и шаблоны на этом устройстве. Восстановить забытый пароль нельзя.',
                )}
        </p>
        <input
          className="field"
          placeholder={locked ? tr('Пароль') : tr('Новый пароль, от 8 символов')}
          type="password"
          autoFocus
          autoComplete="off"
          value={pass}
          onChange={(e) => p(e.target.value)}
        />
        {!locked && (
          <input
            className="field"
            type="password"
            placeholder={tr('Повторите пароль')}
            autoComplete="off"
            value={repeat}
            onChange={(e) => r(e.target.value)}
          />
        )}
        {err && <p className="danger">{err}</p>}
        <button disabled={waiting} className="btn primary" type="submit">
          {locked ? tr('Разблокировать') : secure ? tr('Сменить пароль') : tr('Установить пароль')}
        </button>
        {secure && !locked && (
          <>
            <Button icon={LockKeyhole} onClick={lock} className="outline">
              {tr('Заблокировать сейчас')}
            </Button>
            <Button
              className="danger"
              onClick={async () => {
                if (confirm(tr('Хранить библиотеку без пароля?'))) {
                  await persist('')
                  close()
                }
              }}
            >
              {tr('Снять пароль')}
            </Button>
          </>
        )}
      </form>
    </Dialog>
  )
}
function Library({ items, create, download, remove, useSign }) {
  const [q, type] = useState('')
  const list = items.filter((s) => s.name.toLowerCase().includes(q.toLowerCase()))
  return (
    <main className="wide">
      <div className="row">
        <h1>{tr('Мои подписи')}</h1>
        <i />
        {items.length > 0 && (
          <div className="field user filter">
            <Search />
            <input placeholder={tr('Найти подпись')} value={q} onChange={(e) => type(e.target.value)} />
          </div>
        )}
        <Button className="primary" icon={Plus} onClick={create}>
          {tr('Новая подпись')}
        </Button>
      </div>
      {!list.length ? (
        <div className="empty">
          <LibraryBig />
          <h2>{items.length ? tr('Ничего не найдено') : tr('Здесь будут ваши подписи')}</h2>
          <p>
            {items.length
              ? tr('Измените запрос')
              : tr('Создайте подпись по ФИО, нарисуйте или загрузите фото.')}
          </p>
          {!items.length && (
            <Button icon={Plus} className="outline" onClick={create}>
              {tr('Создать подпись')}
            </Button>
          )}
        </div>
      ) : (
        <div className="cards">
          {list.map((s) => (
            <section className="panel" key={s.id}>
              <div className="preview ruled">
                <img src={s.url} />
              </div>
              <h3 title={s.name}>{s.name}</h3>
              <div className="row">
                <Button className="soft" icon={FilePlus2} onClick={() => useSign(s)}>
                  {tr('В документ')}
                </Button>
                <i />
                <Button icon={Download} tip={tr('Скачать PNG')} onClick={() => download(s)} />
                <Button icon={Trash2} tip={tr('Удалить подпись')} onClick={() => remove(s)} />
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  )
}
function Help({ close }) {
  return (
    <Dialog title={tr('Как пользоваться Росчерком')} onClose={close}>
      <div className="guide">
        <h3>{tr('1. Подготовьте подпись')}</h3>
        <p>
          {tr(
            'Введите ФИО, выберите вариант и настройте росчерк. Можно рисовать от руки и убрать светлый фон с фото. Значок загрузки сохраняет прозрачный PNG.',
          )}
        </p>
        <h3>{tr('2. Разместите её на документе')}</h3>
        <p>
          {tr(
            'Откройте один или несколько файлов. Перетащите подпись на лист. Меняйте размер за угол рамки, перемещайте стрелками и удаляйте клавишей Delete. Используйте Ctrl или ⌘ вместе с Z для отмены и с S для экспорта.',
          )}
        </p>
        <h3>{tr('3. Проверьте копию')}</h3>
        <p>
          {tr(
            'Поиск работает по тексту и полям PDF. На сканах ставьте подпись вручную. В PDF расположение фиксировано. В Word и Excel оно может измениться при открытии или печати. Для нескольких файлов доступен архив ZIP.',
          )}
        </p>
        <p className="note">
          {tr(
            'Работа идёт на устройстве. Сохраняйте документы до закрытия. Используйте собственную подпись или подпись с разрешения владельца. Графическая отметка не подтверждает личность криптографически.',
          )}
        </p>
      </div>
      <Button className="primary full" onClick={close}>
        {tr('Понятно')}
      </Button>
    </Dialog>
  )
}
function App({ initial }) {
  const [prefs, setPrefs] = useState(initial)
  const [status, setStatus] = useState(initial.status)
  const configure = async (patch) => {
    const next = await window.studio.configure(patch)
    applyLanguage(next)
    setPrefs(next)
    tell('')
  }
  useEffect(() => window.studio.onUpdate(setStatus), [])

  const [tab, go] = useState('new'),
    [lib, setLib] = useState(null),
    [secure, safe] = useState(false),
    [modal, show] = useState(null)
  const [toast, tell] = useState(''),
    timer = useRef(),
    [wait, watch] = useState(''),
    [drag, dragTo] = useState(false),
    input = useRef()
  const [docs, update] = useState([]),
    [current, select] = useState(null),
    [choice, choose] = useState(null),
    [fatal, fail] = useState('')
  const [intent, intend] = useState(null)
  const notify = (msg) => {
    clearTimeout(timer.current)
    tell(msg)
    timer.current = setTimeout(() => tell(''), 3600)
  }
  const busy = async (label, fn) => {
    watch(label)
    try {
      return await fn()
    } catch (e) {
      console.error(e)
      notify(checkError(e))
    } finally {
      watch('')
    }
  }
  const unlock = async (pass) => {
    const r = await window.studio.read(pass)
    if (r.locked) {
      show('locked')
      return
    }
    setLib(r.data)
    safe(r.secure)
    show(null)
  }
  useEffect(() => {
    unlock().catch((e) => fail(checkError(e)))
  }, [])
  const dirty = docs.some((d) => d.saved !== d.marks && (d.saved.length || d.marks.length))
  useEffect(() => {
    window.studio.dirty(!!dirty)
  }, [dirty])
  const persist = async (next, pass) => {
    safe(await window.studio.write(next, pass))
    setLib(next)
  }
  const edit = async (next) =>
    busy(tr('Сохраняю…'), async () => {
      await persist(next)
      return true
    })
  const store = async (s) => {
    const existing = lib.list.find((t) => t.url === s.url && t.name === s.name)
    if (existing) {
      notify(tr('Эта подпись уже в библиотеке'))
      return
    }
    const item = { ...s, id: uid() }
    if (await edit({ ...lib, list: [item, ...lib.list] })) {
      choose(item)
      notify(tr('Подпись сохранена в библиотеке'))
    }
  }
  const remove = async (s) => {
    if (confirm(tr('Удалить «') + s.name + tr('» из библиотеки?'))) {
      if ((await edit({ ...lib, list: lib.list.filter((t) => t.id !== s.id) })) && choice?.id === s.id)
        choose(null)
    }
  }
  const download = (s) =>
    busy(tr('Сохраняю PNG…'), async () => {
      if (await save(baseName(s.name + '.png') + tr(' — подпись.png'), dataBytes(s.url)))
        notify(tr('PNG сохранён'))
    })
  const files = async (arr) => {
    if (!arr.length || !lib || wait) return
    const loaded = [],
      errors = []
    for (const [j, f] of [...arr].entries()) {
      watch(tr('Открываю ') + (j + 1) + tr(' из ') + arr.length + ' · ' + f.name)
      try {
        loaded.push(await loadDoc(f))
      } catch (e) {
        console.error(e)
        errors.push(f.name + ' — ' + checkError(e))
      }
    }
    watch('')
    if (loaded.length) {
      update([...docs, ...loaded])
      select(loaded[0].id)
      go('docs')
    }
    if (errors.length) alert(errors.join('\n'))
  }
  const open = () => input.current.click()
  const useSign = (s) => {
    choose(s)
    intend({ ...s, request: uid() })
    go('docs')
    if (!docs.length) open()
  }
  const lock = async () => {
    if (dirty && !confirm(tr('Закрыть документы без сохранения и заблокировать приложение?'))) return
    await window.studio.lock()
    docs.forEach((d) => d.pdf.loadingTask.destroy().catch(() => {}))
    update([])
    select(null)
    choose(null)
    intend(null)
    setLib(null)
    go('new')
    show('locked')
  }
  const close = () => show(null)
  if (fatal)
    return (
      <div className="empty">
        <h2>{tr('Не удалось открыть библиотеку')}</h2>
        <p>{fatal}</p>
      </div>
    )
  if (!lib)
    return modal === 'locked' ? (
      <Password locked unlock={unlock} prefs={prefs} configure={configure} />
    ) : (
      <Wait>{tr('Открываю библиотеку…')}</Wait>
    )
  return (
    <div
      className="app"
      onDragOver={(e) => {
        e.preventDefault()
        if (e.dataTransfer.types.includes('Files') && !modal) dragTo(!e.target.closest('.photo'))
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) dragTo(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        dragTo(false)
        if (!modal) files(e.dataTransfer.files)
      }}
    >
      <header>
        <Logo />
        <nav>
          {[
            ['new', tr('Создание'), Signature],
            ['lib', tr('Библиотека'), LibraryBig],
            ['docs', tr('Документы'), Files],
          ].map(([k, t, I]) => (
            <Button key={k} className={tab === k ? 'active' : ''} onClick={() => go(k)} icon={I}>
              {t}
              {k === 'docs' && !!docs.length && <span className="count">{docs.length}</span>}
            </Button>
          ))}
        </nav>
        <i />
        <LanguageButton prefs={prefs} status={status} show={() => show('preferences')} />
        <Button icon={CircleHelp} tip={tr('Справка')} onClick={() => show('help')} />
        <Button
          icon={secure ? LockKeyhole : UnlockKeyhole}
          tip={tr('Защита библиотеки')}
          onClick={() => show('vault')}
        />
        <span className="sep" />
        <Button className="primary" icon={FolderOpen} onClick={open}>
          {tr('Открыть документ')}
        </Button>
        <input
          type="file"
          multiple
          ref={input}
          hidden
          accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
          onChange={(e) => {
            files(Array.from(e.target.files))
            e.target.value = ''
          }}
        />
      </header>
      <div className="body" hidden={tab !== 'new'}>
        <Create {...{ store, useSign, download, notify }} />
      </div>
      {tab === 'lib' && (
        <Library items={lib.list} create={() => go('new')} {...{ download, remove, useSign }} />
      )}
      {tab === 'docs' &&
        (!docs.length ? (
          <main className="wide">
            <h1>{tr('Документы')}</h1>
            <div className="empty drop">
              <Upload />
              <h2>{tr('Перетащите документы сюда')}</h2>
              <p>{tr('PDF, Word, Excel, JPG или PNG · Можно сразу несколько')}</p>
              <Button className="primary" onClick={open} icon={FolderPlus}>
                {tr('Выбрать файлы')}
              </Button>
              {choice && (
                <div className="pending">
                  <img src={choice.url} />
                  {tr('Подпись готова к вставке')}
                </div>
              )}
            </div>
          </main>
        ) : (
          <Editor
            {...{ docs, update, current, select, choice, choose, lib, edit, notify, busy, intent, intend }}
            create={() => go('new')}
          />
        ))}
      {modal === 'preferences' && <Preferences {...{ prefs, status, configure, dirty, close, notify }} />}
      {modal === 'help' && <Help close={close} />}
      {modal === 'vault' && <Password {...{ secure, lock, close }} persist={(pass) => persist(lib, pass)} />}
      {drag && (
        <div className="veil drag">
          <div>
            <Upload />
            {tr('Перетащите файлы сюда')}
          </div>
        </div>
      )}
      {wait && <Wait>{wait}</Wait>}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  )
}
window.studio.settings().then((initial) => {
  applyLanguage(initial)
  createRoot(document.getElementById('root')).render(<App initial={initial} />)
})
