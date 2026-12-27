const { _electron } = require('playwright-core')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
async function run(fn, dir = 'qa') {
  const profile = path.resolve(root, '../' + dir)
  if (!dir.startsWith('test-en-')) {
    const fs = require('node:fs')
    fs.mkdirSync(profile, { recursive: true })
    fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({ choice: 'ru', auto: false }))
  }
  const app = await _electron.launch({
    executablePath: process.env.APP_BINARY || require('electron'),
    args: ['--user-data-dir=' + path.resolve(root, '../' + dir), ...(process.env.APP_BINARY ? [] : [root])],
    cwd: root,
    timeout: 25000,
  })
  try {
    const w = await app.firstWindow()
    w.on('console', (m) => {
      if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 500))
    })
    w.on('pageerror', (e) => console.error(e.message, e.stack?.slice(0, 500)))
    w.setDefaultTimeout(7500)
    const size = async (width, height) =>
      app.evaluate(
        ({ BrowserWindow }, rect) => BrowserWindow.getAllWindows()[0].setContentSize(...rect),
        [width, height],
      )
    const snap = async (name) => {
      await w.waitForTimeout(300)
      await w.screenshot({ path: '../' + name + '.png', scale: 'css' })
    }
    await w.waitForTimeout(600)
    await fn(w, snap, size, app)
  } finally {
    await app
      .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
      .catch(() => {})
    await app.close()
  }
}
module.exports = run
if (require.main === module)
  run(async (w, snap, size) => {
    console.log(await w.locator('body').innerText())
    await snap('home')
    await size(1000, 680)
    await snap('small')
  })
