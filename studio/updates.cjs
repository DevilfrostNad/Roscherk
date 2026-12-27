const crypto = require('node:crypto')
const path = require('node:path')
const fs = require('node:fs/promises')
const { createReadStream, readFileSync } = require('node:fs')
const { Readable, Transform } = require('node:stream')
const { pipeline } = require('node:stream/promises')
const { createWriteStream } = require('node:fs')
const repo = 'DevilfrostNad/Roscherk'
const endpoint = 'https://api.github.com/repos/' + repo + '/releases/latest'
const names = { win32: 'Roscherk-Setup-x64.exe', darwin: 'Roscherk-macOS.dmg' }
const stable = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/
function newer(v, local) {
  if (!stable.test(v) || !stable.test(local)) return false
  const a = v.split('.').map(Number),
    b = local.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}
function signatureData(version, name, size, hash) {
  return Buffer.from(['Roscherk', version, name, String(size), hash].join('\n') + '\n')
}
async function digest(file) {
  const h = crypto.createHash('sha256')
  for await (const chunk of createReadStream(file)) h.update(chunk)
  return h.digest('hex')
}
function assertSafe(ok) {
  if (!ok) throw Error('integrity')
}
function asset(release, name, max) {
  const url = 'https://github.com/' + repo + '/releases/download/' + release.tag_name + '/' + name
  const item = release.assets.find((a) => a.name === name)
  assertSafe(
    item &&
      item.state === 'uploaded' &&
      item.browser_download_url === url &&
      Number.isSafeInteger(item.size) &&
      item.size > 0 &&
      item.size <= max,
  )
  return { url, size: item.size, hash: item.digest }
}
// No tokens, cookies, document data, or user-supplied URLs enter the updater.
async function request(url, signal) {
  const hosts = [
    'api.github.com',
    'github.com',
    'release-assets.githubusercontent.com',
    'objects.githubusercontent.com',
  ]
  for (let n = 0; n < 5; n++) {
    const u = new URL(url)
    assertSafe(u.protocol === 'https:' && hosts.includes(u.host) && !u.username && !u.password)
    const result = await fetch(u, {
      headers: { 'User-Agent': 'Roscherk-update', Accept: '*/*' },
      signal,
      redirect: 'manual',
      credentials: 'omit',
    })
    if ([301, 302, 303, 307, 308].includes(result.status)) {
      await result.body?.cancel()
      url = new URL(result.headers.get('location'), u).href
      continue
    }
    if (result.status !== 200) throw Error('connection')
    return result
  }
  throw Error('connection')
}
async function json(response, max) {
  let size = 0
  const chunks = []
  for await (const chunk of response.body) {
    size += chunk.length
    assertSafe(size <= max)
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}
class Updates {
  constructor({ version, dir, changed, install, platform = process.platform, get = request, publicKey }) {
    this.version = version
    this.dir = dir
    this.name = names[platform]
    this.changed = changed
    this.installer = install
    this.get = get
    this.publicKey = publicKey || readFileSync(path.join(__dirname, 'update-public.pem'))
    this.status = { phase: 'idle' }
  }
  emit(phase, fields = {}) {
    this.status = { phase, ...fields }
    this.changed(this.status)
  }
  schedule(active) {
    if (this.active === active) return
    this.active = active
    clearTimeout(this.timer)
    clearInterval(this.interval)
    if (!active) {
      if (this.autoRequest) this.cancel()
      return
    }
    this.timer = setTimeout(() => this.check(), 18000)
    this.interval = setInterval(() => this.check(), 6 * 3600000)
  }
  stop() {
    this.schedule(false)
    this.cancel()
  }
  cancel() {
    this.operation?.abort()
  }
  async check(manual = false) {
    if (this.operation || !this.name || this.status.phase === 'installing') return
    if (!manual && this.status.phase === 'ready') return
    const c = new AbortController()
    this.operation = c
    this.autoRequest = !manual
    this.emit('checking')
    const metadata = () => AbortSignal.any([c.signal, AbortSignal.timeout(25000)])
    let partial
    try {
      const rel = await json(await this.get(endpoint, metadata()), 1024 * 1024)
      assertSafe(typeof rel.tag_name === 'string' && Array.isArray(rel.assets))
      const version = rel.tag_name.slice(1)
      if (rel.draft || rel.prerelease || !rel.tag_name.startsWith('v') || !newer(version, this.version)) {
        this.emit('current')
        await this.cleanup(this.version)
        return
      }
      const meta = asset(rel, 'updates.json', 16384)
      const file = asset(rel, this.name, 800 * 1024 * 1024)
      const signatures = await json(await this.get(meta.url, metadata()), 16384)
      const entry = signatures.files?.[this.name]
      assertSafe(
        signatures.version === version &&
          entry &&
          entry.size === file.size &&
          /^[a-f0-9]{64}$/.test(entry.sha256) &&
          file.hash === 'sha256:' + entry.sha256 &&
          typeof entry.signature === 'string' &&
          crypto.verify(
            null,
            signatureData(version, this.name, entry.size, entry.sha256),
            this.publicKey,
            Buffer.from(entry.signature, 'base64'),
          ),
      )
      c.signal.throwIfAborted()
      await fs.mkdir(this.dir, { recursive: true, mode: 0o700 })
      await this.cleanup(version)
      const dest = path.join(this.dir, version + '-' + this.name)
      const cached = await fs.lstat(dest).catch(() => null)
      if (!cached?.isFile() || cached.size !== file.size || (await digest(dest)) !== entry.sha256) {
        this.emit('downloading', { version, percent: 0 })
        partial = dest + '.part'
        await fs.rm(partial, { force: true })
        const signal = AbortSignal.any([c.signal, AbortSignal.timeout(30 * 60 * 1000)])
        const response = await this.get(file.url, signal)
        const h = crypto.createHash('sha256')
        let count = 0
        const track = new Transform({
          transform: (chunk, encoding, next) => {
            count += chunk.length
            if (count > file.size) return next(Error('integrity'))
            h.update(chunk)
            const percent = Math.floor((100 * count) / file.size)
            if (percent !== this.status.percent) this.emit('downloading', { version, percent })
            next(null, chunk)
          },
        })
        await pipeline(
          Readable.fromWeb(response.body),
          track,
          createWriteStream(partial, { flags: 'wx', mode: 0o600 }),
          { signal },
        )
        assertSafe(count === file.size && h.digest('hex') === entry.sha256)
        await fs.rename(partial, dest)
        partial = null
      }
      c.signal.throwIfAborted()
      this.ready = { dest, version, hash: entry.sha256 }
      this.emit('ready', { version })
    } catch (e) {
      if (c.signal.aborted) this.emit('idle')
      else this.emit(e.message === 'integrity' ? 'integrity' : 'offline')
    } finally {
      if (partial) await fs.rm(partial, { force: true }).catch(() => {})
      this.operation = null
    }
  }
  async cleanup(target) {
    const files = await fs.readdir(this.dir).catch(() => [])
    for (const f of files) {
      if (!/^\d+\.\d+\.\d+-Roscherk-(Setup-x64\.exe|macOS\.dmg)(\.part)?$/.test(f)) continue
      if (target !== this.version && f === target + '-' + this.name) continue
      await fs.unlink(path.join(this.dir, f)).catch(() => {})
    }
  }
  async install() {
    if (this.operation || this.status.phase !== 'ready' || !this.ready) return
    const { dest, version, hash } = this.ready
    this.emit('installing', { version })
    try {
      assertSafe((await fs.lstat(dest)).isFile() && (await digest(dest)) === hash)
      const manual = await this.installer(dest, version)
      if (manual) this.emit('manual', { version })
    } catch (e) {
      if (e.message === 'busy') this.emit('ready', { version, busy: true })
      else this.emit(e.message === 'integrity' ? 'integrity' : 'installError')
    }
  }
}
module.exports = { Updates, signatureData, digest, newer, names }
