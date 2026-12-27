const { tr } = require('./locale.cjs')
const crypto = require('node:crypto')
const fs = require('node:fs/promises')
const derive = require('node:util').promisify(crypto.scrypt)
const opts = { N: 65536, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }
class Vault {
  constructor(file) {
    this.file = file
    this.lock()
  }
  lock() {
    this.key?.fill(0)
    this.key = null
    this.salt = null
    this.open = false
  }
  async read(pass) {
    let raw
    try {
      raw = JSON.parse(await fs.readFile(this.file, 'utf8'))
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
      raw = { data: { list: [], templates: [] } }
    }
    if (!raw.salt) {
      if (!Array.isArray(raw.data?.list)) throw Error(tr('Не удалось прочитать библиотеку'))
      this.open = true
      return { data: raw.data, secure: false }
    }
    if (!pass) return { locked: true }
    const key = await derive(pass, Buffer.from(raw.salt, 'base64'), 32, opts)
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(raw.iv, 'base64'))
      decipher.setAuthTag(Buffer.from(raw.tag, 'base64'))
      const text = Buffer.concat([decipher.update(Buffer.from(raw.data, 'base64')), decipher.final()])
      const data = JSON.parse(text.toString('utf8'))
      this.key = key
      this.salt = raw.salt
      this.open = true
      return { data, secure: true }
    } catch {
      key.fill(0)
      throw Error(tr('Неверный пароль или файл повреждён'))
    }
  }
  async write(data, newPassword) {
    if (!this.open) throw Error(tr('Библиотека заблокирована'))
    let { key, salt } = this
    if (newPassword !== undefined) {
      if (newPassword && newPassword.length < 8) throw Error(tr('Минимум 8 символов'))
      salt = newPassword ? crypto.randomBytes(16).toString('base64') : null
      key = salt ? await derive(newPassword, Buffer.from(salt, 'base64'), 32, opts) : null
    }
    let raw = { data }
    if (key) {
      const iv = crypto.randomBytes(12)
      const enc = crypto.createCipheriv('aes-256-gcm', key, iv)
      const body = Buffer.concat([enc.update(JSON.stringify(data), 'utf8'), enc.final()])
      raw = {
        salt,
        iv: iv.toString('base64'),
        tag: enc.getAuthTag().toString('base64'),
        data: body.toString('base64'),
      }
    }
    const tmp = this.file + '.' + crypto.randomUUID() + '.tmp'
    try {
      await fs.writeFile(tmp, JSON.stringify(raw), { mode: 0o600, flag: 'wx' })
      await fs.rename(tmp, this.file)
    } finally {
      await fs.unlink(tmp).catch(() => {})
    }
    if (key !== this.key) this.key?.fill(0)
    this.key = key
    this.salt = salt
    return !!key
  }
}
module.exports = Vault
