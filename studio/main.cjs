const { tr, setLocale, resolveLanguage } = require('./locale.cjs')
const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  protocol,
  net,
  session,
  Menu,
  utilityProcess,
} = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const fs = require('node:fs/promises')
const Vault = require('./vault.cjs')
const { Updates } = require('./updates.cjs')
const { installUpdate } = require('./install.cjs')
// Preserve the original Electron profile, including encrypted libraries, on upgrade.
const oldProfile = path.join(app.getPath('appData'), 'Росчерк')
if (
  app.isPackaged &&
  !app.commandLine.hasSwitch('user-data-dir') &&
  require('node:fs').existsSync(path.join(oldProfile, 'biblioteka.json'))
)
  app.setPath('userData', oldProfile)
const prefPath = path.join(app.getPath('userData'), 'settings.json')
let prefs = { choice: 'system', auto: true },
  updater,
  system,
  preferencesQueue = Promise.resolve()
function settings() {
  return {
    ...prefs,
    language: resolveLanguage(prefs.choice, system),
    version: app.getVersion(),
    status: updater.status,
  }
}
function switchLanguage() {
  setLocale(resolveLanguage(prefs.choice, system))
  rebuildMenu()
  win?.setTitle(tr('Росчерк'))
}
async function configure(changes) {
  const next = { ...prefs }
  if (['ru', 'en', 'system'].includes(changes?.choice)) next.choice = changes.choice
  if (typeof changes?.auto === 'boolean') next.auto = changes.auto
  await fs.writeFile(prefPath + '.tmp', JSON.stringify(next), { mode: 0o600 })
  await fs.rename(prefPath + '.tmp', prefPath)
  prefs = next
  switchLanguage()
  updater.schedule(prefs.auto && app.isPackaged)
  return settings()
}
const mac = process.platform === 'darwin'
const source = 'roscherk://app/'
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'roscherk',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
])
let win,
  vault,
  dirty = false,
  writing = false
const running = new Set()
function convert(bytes, from, to) {
  if (!['doc:docx', 'xls:xlsx', 'docx:pdf', 'xlsx:pdf', 'docx:doc', 'xlsx:xls'].includes(from + ':' + to))
    throw Error(tr('Неизвестный формат'))
  if (bytes.byteLength > 150 * 1024 * 1024) throw Error(tr('Слишком большой файл Office'))
  return new Promise((resolve, reject) => {
    const dir = app.isPackaged ? path.join(process.resourcesPath, 'engine') : __dirname
    const p = utilityProcess.fork(path.join(dir, 'office.cjs'), [], {
      serviceName: tr('Росчерк • Office'),
      stdio: 'ignore',
      cwd: dir,
    })
    running.add(p)
    p.once('spawn', () => p.postMessage({ bytes, from, to }))
    const timer = setTimeout(() => {
      reject(Error(tr('Превышено время конвертации')))
      p.kill()
    }, 120000)
    p.once('message', (r) => {
      clearTimeout(timer)
      if (r.error) {
        console.error(r.error)
        reject(Error(tr('Не удалось преобразовать документ. Проверьте формат и защиту файла.')))
      } else resolve(r.bytes)
      p.kill()
    })
    p.once('exit', () => {
      running.delete(p)
      clearTimeout(timer)
      reject(Error(tr('Модуль Office завершил работу. Проверьте файл.')))
    })
  })
}
function handle(name, fn) {
  ipcMain.handle(name, async (e, ...args) => {
    if (!e.senderFrame?.url.startsWith(source) || e.sender !== win.webContents) throw Error(tr('Недоступно'))
    return fn(...args)
  })
}
function rebuildMenu() {
  Menu.setApplicationMenu(
    mac
      ? Menu.buildFromTemplate([
          {
            label: tr('Росчерк'),
            submenu: [
              { role: 'about', label: tr('О программе') },
              { type: 'separator' },
              { role: 'hide', label: tr('Скрыть') },
              { role: 'quit', label: tr('Выйти') },
            ],
          },
          {
            label: tr('Правка'),
            submenu: ['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'].map((role, i) => ({
              role,
              label: [
                tr('Отменить'),
                tr('Повторить'),
                tr('Вырезать'),
                tr('Копировать'),
                tr('Вставить'),
                tr('Выбрать всё'),
              ][i],
            })),
          },
          {
            label: tr('Окно'),
            submenu: [
              { role: 'minimize', label: tr('Свернуть') },
              { role: 'close', label: tr('Закрыть') },
            ],
          },
        ])
      : null,
  )
}
function create() {
  vault = new Vault(path.join(app.getPath('userData'), 'biblioteka.json'))
  win = new BrowserWindow({
    title: tr('Росчерк'),
    width: 1390,
    height: 910,
    minWidth: 1000,
    minHeight: 680,
    backgroundColor: '#f6f7fa',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      devTools: !app.isPackaged,
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.once('ready-to-show', () => win.show())
  win.on('close', (e) => {
    if (writing) {
      e.preventDefault()
      return
    }
    if (
      dirty &&
      dialog.showMessageBoxSync(win, {
        type: 'question',
        message: tr('В документах остались несохранённые изменения.'),
        buttons: [tr('Продолжить работу'), tr('Закрыть без сохранения')],
        cancelId: 0,
        defaultId: 0,
      }) !== 1
    )
      e.preventDefault()
  })
  win.on('closed', () => {
    dirty = false
    vault.lock()
    for (const p of running) p.kill()
    win = null
  })
  win.loadURL(source + 'index.html')
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (win) {
      win.restore()
      win.focus()
    } else if (app.isReady()) create()
  })
  app.whenReady().then(async () => {
    const root = path.join(__dirname, 'dist')
    protocol.handle('roscherk', (req) => {
      const url = new URL(req.url)
      const target = path.resolve(root, '.' + decodeURIComponent(url.pathname))
      if (url.hostname !== 'app' || !target.startsWith(root + path.sep))
        return new Response(null, { status: 403 })
      return net.fetch(pathToFileURL(target).href)
    })
    session.defaultSession.setPermissionRequestHandler((wc, p, cb) => cb(false))
    session.defaultSession.webRequest.onBeforeRequest(
      { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
      (_, cb) => cb({ cancel: true }),
    )
    system = app.getPreferredSystemLanguages()[0] || app.getLocale()
    try {
      const config = JSON.parse(await fs.readFile(prefPath, 'utf8'))
      if (['ru', 'en', 'system'].includes(config.choice)) prefs.choice = config.choice
      prefs.auto = config.auto !== false
    } catch {}
    switchLanguage()
    updater = new Updates({
      version: app.getVersion(),
      dir: path.join(app.getPath('userData'), 'updates'),
      changed: (state) => {
        if (win && !win.isDestroyed()) win.webContents.send('update-status', state)
      },
      install: async (file, version) => {
        if (!app.isPackaged) throw Error('development')
        if (dirty || writing || running.size) throw Error('busy')
        return installUpdate(file, version, () => !dirty && !writing && !running.size)
      },
    })
    handle('settings', settings)
    handle('configure', (changes) => {
      const task = preferencesQueue.then(() => configure(changes))
      preferencesQueue = task.catch(() => {})
      return task
    })
    handle('checkUpdate', () => updater.check(true))
    handle('installUpdate', () => updater.install())
    handle('cancelUpdate', () => updater.cancel())
    updater.schedule(prefs.auto && app.isPackaged)
    app.on('will-quit', () => updater.stop())
    handle('convert', convert)
    handle('read', (p) => vault.read(p))
    handle('lock', () => vault.lock())
    handle('dirty', (v) => (dirty = v))
    handle('write', async (...args) => {
      if (writing) throw Error(tr('Сохранение уже выполняется'))
      writing = true
      try {
        return await vault.write(...args)
      } finally {
        writing = false
      }
    })
    handle('save', async (name, bytes) => {
      const ext = path.extname(name).slice(1).toLowerCase()
      if (!['png', 'jpg', 'pdf', 'docx', 'xlsx', 'doc', 'xls', 'zip'].includes(ext))
        throw Error(tr('Формат недоступен'))
      const r = await dialog.showSaveDialog(win, {
        title: tr('Сохранить копию'),
        defaultPath: path.basename(name),
        filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
      })
      if (r.canceled) return false
      if (path.extname(r.filePath).toLowerCase() !== '.' + ext) throw Error(tr('Оставьте расширение .') + ext)
      writing = true
      try {
        await fs.writeFile(r.filePath, Buffer.from(bytes))
        return true
      } finally {
        writing = false
      }
    })
    create()
    app.on('activate', () => {
      if (!win) create()
    })
  })
  app.on('window-all-closed', () => {
    if (!mac) app.quit()
  })
}
