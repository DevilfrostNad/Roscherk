import React, { useState } from 'react'
import {
  Globe2,
  ChevronDown,
  RefreshCw,
  DownloadCloud,
  Check,
  ArrowUpCircle,
  AlertTriangle,
} from 'lucide-react'
import { tr } from '../locale.cjs'
import { Button, Dialog, Select } from './ui'
export function LanguageButton({ prefs, status, show }) {
  const ready = status.phase === 'ready'
  return (
    <Button
      icon={ready ? ArrowUpCircle : Globe2}
      className={'languageButton' + (ready ? ' soft' : '')}
      tip={ready ? tr('Обновление готово') : 'Language / Язык'}
      onClick={show}
    >
      {ready ? tr('Обновить') : prefs.language.toUpperCase()}
      <ChevronDown />
    </Button>
  )
}
export function Preferences({ prefs, status, configure, dirty, close, notify }) {
  const [saving, setSaving] = useState(false)
  const act = async (fn) => {
    setSaving(true)
    try {
      await fn()
    } catch {
      notify(tr('Не удалось сохранить настройки'))
    } finally {
      setSaving(false)
    }
  }
  const { phase, percent, version, busy } = status
  const active = ['downloading', 'checking'].includes(phase)
  const blocked = (!!dirty || busy) && phase === 'ready'
  const errors = ['installError', 'integrity', 'offline']
  const messages = {
    idle: tr('Проверка через GitHub Releases'),
    current: tr('У вас последняя версия'),
    checking: tr('Проверяю обновления…'),
    downloading: tr('Скачиваю обновление') + ' ' + (version || '') + ' · ' + percent + '%',
    ready: tr('Готова версия') + ' ' + (version || ''),
    integrity: tr('Проверка подлинности не пройдена. Установка отменена.'),
    offline: tr('Нет связи с GitHub. Проверьте подключение и повторите попытку.'),
    installing: tr('Устанавливаю обновление…'),
    installError: tr('Не удалось установить обновление. Проверьте права на запись и свободное место.'),
    manual: tr('Перетащите Roscherk из открытого образа в «Программы».'),
  }
  const Icon = errors.includes(phase)
    ? AlertTriangle
    : phase === 'current'
      ? Check
      : phase === 'ready'
        ? DownloadCloud
        : RefreshCw
  return (
    <Dialog title={tr('Язык и обновления')} onClose={phase === 'installing' ? null : close}>
      <div className="prefs">
        <div className="row prefLang">
          <Globe2 />
          <b>Language / Язык</b>
          <i />
          <Select
            label="Language / Язык"
            value={prefs.choice}
            options={{ system: tr('Как в системе'), ru: 'Русский', en: 'English' }}
            onChange={(choice) => act(() => configure({ choice }))}
          />
        </div>
        <div className="row">
          <h3>{tr('Обновления')}</h3>
          <i />
          <b className="version">Roscherk {prefs.version}</b>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={prefs.auto}
            disabled={saving || phase === 'installing'}
            onChange={(e) => act(() => configure({ auto: e.target.checked }))}
          />
          {tr('Проверять и скачивать автоматически')}
        </label>
        <p>
          {tr(
            'Только для обновлений приложение обращается к GitHub. Документы и подписи остаются на устройстве. Установка начнётся после вашего подтверждения.',
          )}
        </p>
        <div className={'updateState ' + (errors.includes(phase) ? 'danger' : '')} role="status">
          <Icon />
          <div>
            {messages[phase]}
            {phase === 'downloading' && <progress value={percent} max="100" />}
            {blocked && <p>{tr('Сначала сохраните изменения и дождитесь завершения операций.')}</p>}
          </div>
        </div>
        <div className="row">
          <Button className="outline" disabled={phase === 'installing'} onClick={close}>
            {tr('Закрыть')}
          </Button>
          <i />
          {active ? (
            <Button onClick={() => window.studio.cancelUpdate()}>{tr('Отменить')}</Button>
          ) : phase === 'ready' ? (
            <Button
              icon={ArrowUpCircle}
              className="primary"
              disabled={!!dirty || saving}
              onClick={() => act(() => window.studio.installUpdate())}
            >
              {tr('Установить и перезапустить')}
            </Button>
          ) : (
            <Button
              icon={RefreshCw}
              className="primary"
              disabled={saving || phase === 'installing'}
              onClick={() => window.studio.checkUpdate()}
            >
              {tr('Проверить обновления')}
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  )
}
