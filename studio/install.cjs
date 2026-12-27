const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { spawn, execFile } = require('node:child_process')
const execute = require('node:util').promisify(execFile)

async function stageMac(file, version, appPath, canQuit, trash) {
  if (!appPath.endsWith('.app') || appPath.startsWith('/Volumes/') || appPath.includes('/AppTranslocation/'))
    return false
  const parent = path.dirname(appPath)
  try {
    await fs.access(parent, fs.constants.W_OK)
  } catch {
    return false
  }
  const mount = await fs.mkdtemp(path.join(os.tmpdir(), 'roscherk-image-'))
  let mounted = false,
    stage
  try {
    await execute(
      '/usr/bin/hdiutil',
      ['attach', '-readonly', '-nobrowse', '-noautoopen', '-mountpoint', mount, file],
      { timeout: 100000 },
    )
    mounted = true
    const bundle = path.join(mount, 'Roscherk.app')
    if (!(await fs.lstat(bundle)).isDirectory()) throw Error('integrity')
    stage = await fs.mkdtemp(path.join(parent, '.roscherk-update-'))
    const replacement = path.join(stage, 'Roscherk.app')
    await execute('/usr/bin/ditto', [bundle, replacement], { timeout: 120000 })
    const plist = path.join(replacement, 'Contents', 'Info.plist')
    for (const [key, value] of [
      ['CFBundleIdentifier', 'studio.roscherk.desktop'],
      ['CFBundleShortVersionString', version],
      ['CFBundleExecutable', 'Roscherk'],
    ]) {
      const { stdout } = await execute('/usr/bin/plutil', ['-extract', key, 'raw', '-o', '-', plist])
      if (stdout.trim() !== value) throw Error('integrity')
    }
    await execute('/usr/bin/codesign', ['--verify', '--deep', '--strict', replacement], { timeout: 60000 })
    if (!canQuit()) throw Error('busy')
    const backup = path.join(stage, 'Previous.app')
    await fs.rename(appPath, backup)
    try {
      await fs.rename(replacement, appPath)
    } catch (e) {
      // Preserve the backup even if the original path was taken by another app.
      try {
        await fs.rename(backup, appPath)
      } catch {
        stage = null
      }
      throw e
    }
    // Keep the previous application recoverable until the user empties Trash.
    if (trash)
      try {
        await trash(backup)
      } catch {
        stage = null
      }
    return true
  } finally {
    if (mounted) await execute('/usr/bin/hdiutil', ['detach', mount], { timeout: 30000 }).catch(() => {})
    await fs.rmdir(mount).catch(() => {})
    if (stage) await fs.rm(stage, { recursive: true, force: true }).catch(() => {})
  }
}
async function installUpdate(file, version, canQuit) {
  const { app, shell, BrowserWindow } = require('electron')
  if (!canQuit()) throw Error('busy')
  const win = BrowserWindow.getAllWindows()[0]
  win?.setEnabled(false)
  let relaunch = false
  try {
    if (process.platform === 'darwin') {
      const executable = app.getPath('exe')
      const appPath = path.resolve(executable, '../../..')
      if (!(await stageMac(file, version, appPath, canQuit, (p) => shell.trashItem(p)))) {
        if (await shell.openPath(file)) throw Error('install')
        return true
      }
      app.relaunch({ execPath: executable, args: [] })
    } else if (process.platform === 'win32') {
      await new Promise((ok, fail) => {
        const child = spawn(file, ['/S', '--updated', '--force-run'], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        })
        child.once('error', fail)
        child.once('spawn', () => {
          child.unref()
          ok()
        })
      })
    } else throw Error('unsupported')
    relaunch = true
    app.quit()
    return false
  } finally {
    if (!relaunch && !win?.isDestroyed()) win?.setEnabled(true)
  }
}
module.exports = { installUpdate, stageMac }
