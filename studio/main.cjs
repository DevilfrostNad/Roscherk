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
    throw Error('Неизвестный формат')
  if (bytes.byteLength > 150 * 1024 * 1024) throw Error('Слишком большой файл Office')
  return new Promise((resolve, reject) => {
    const dir = app.isPackaged ? path.join(process.resourcesPath, 'engine') : __dirname
    const p = utilityProcess.fork(path.join(dir, 'office.cjs'), [], {
      serviceName: 'Росчерк • Office',
      stdio: 'ignore',
      cwd: dir,
    })
    running.add(p)
    p.once('spawn', () => p.postMessage({ bytes, from, to }))
    const timer = setTimeout(() => {
      reject(Error('Превышено время конвертации'))
      p.kill()
    }, 120000)
    p.once('message', (r) => {
      clearTimeout(timer)
      if (r.error) {
        console.error(r.error)
        reject(Error('Не удалось преобразовать документ. Проверьте формат и защиту файла.'))
      } else resolve(r.bytes)
      p.kill()
    })
    p.once('exit', () => {
      running.delete(p)
      clearTimeout(timer)
      reject(Error('Модуль Office завершил работу. Проверьте файл.'))
    })
  })
}
function handle(name, fn) {
  ipcMain.handle(name, async (e, ...args) => {
    if (!e.senderFrame?.url.startsWith(source) || e.sender !== win.webContents) throw Error('Недоступно')
    return fn(...args)
  })
}
function create() {
  vault = new Vault(path.join(app.getPath('userData'), 'biblioteka.json'))
  win = new BrowserWindow({
    title: 'Росчерк',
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
        message: 'В документах остались несохранённые изменения.',
        buttons: ['Продолжить работу', 'Закрыть без сохранения'],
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
  app.whenReady().then(() => {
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
    Menu.setApplicationMenu(
      mac
        ? Menu.buildFromTemplate([
            {
              label: 'Росчерк',
              submenu: [
                { role: 'about', label: 'О программе' },
                { type: 'separator' },
                { role: 'hide', label: 'Скрыть' },
                { role: 'quit', label: 'Выйти' },
              ],
            },
            {
              label: 'Правка',
              submenu: ['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'].map((role, i) => ({
                role,
                label: ['Отменить', 'Повторить', 'Вырезать', 'Копировать', 'Вставить', 'Выбрать всё'][i],
              })),
            },
            {
              label: 'Окно',
              submenu: [
                { role: 'minimize', label: 'Свернуть' },
                { role: 'close', label: 'Закрыть' },
              ],
            },
          ])
        : null,
    )
    handle('convert', convert)
    handle('read', (p) => vault.read(p))
    handle('lock', () => vault.lock())
    handle('dirty', (v) => (dirty = v))
    handle('write', async (...args) => {
      if (writing) throw Error('Сохранение уже выполняется')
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
        throw Error('Формат недоступен')
      const r = await dialog.showSaveDialog(win, {
        title: 'Сохранить копию',
        defaultPath: path.basename(name),
        filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
      })
      if (r.canceled) return false
      if (path.extname(r.filePath).toLowerCase() !== '.' + ext) throw Error('Оставьте расширение .' + ext)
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
