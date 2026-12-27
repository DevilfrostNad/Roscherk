const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const path = require('node:path')
const os = require('node:os')
const fs = require('node:fs/promises')
const { Updates, signatureData, names, newer } = require('../updates.cjs')
const { resolveLanguage } = require('../locale.cjs')
test('System language, English fallback, explicit overrides', () => {
  for (const [choice, os, expected] of [
    ['system', 'ru-RU', 'ru'],
    ['system', 'ru', 'ru'],
    ['system', 'de-DE', 'en'],
    ['en', 'ru', 'en'],
    ['ru', 'en-US', 'ru'],
  ])
    assert.equal(resolveLanguage(choice, os), expected)
})
test('Stable releases only, integer ordering and no downgrades', () => {
  for (const bad of ['1.1.0', '1.0.20', '1.2.0-beta.1', '01.1.1', '../../2.0.0', '2.1', '1.0.1'])
    assert.equal(newer(bad, '1.1.0'), false)
  for (const good of ['1.10.0', '2.0.0', '1.1.1']) assert.equal(newer(good, '1.1.0'), true)
})
test('Names, diacritics, apostrophes, initials and name order', async () => {
  const { parseName } = await import('../src/names.js')
  const { upper, lower } = await import('../src/letters.js')
  for (const l of 'abcdefghijklmnopqrstuvwxyzабвгдеёжзийклмнопрстуфхцчшщъыьэюя') {
    assert.ok(upper[l.toUpperCase()] && lower[l], l)
  }
  for (const s of [
    'İpek Çelik',
    'Anaïs O’Neill',
    'Łukasz Żółć',
    'José García-López',
    'Zoë Müller',
    'Søren Østergård',
  ])
    assert.ok(parseName(s, 'last'), s)
  assert.deepEqual(parseName('Alex J. Morgan', 'last').family, parseName('Morgan Alex J.', 'first').family)
  assert.equal(
    parseName('Alex J. Morgan', 'last')
      .initials.map((l) => l.char)
      .join(''),
    'aj',
  )
  assert.equal(parseName('123', 'last'), null)
})
async function simulate(t, platform = 'darwin', variant = 'ok') {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519')
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'roscherk-test-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const version = '1.2.0'
  const bytes = Buffer.from('test-release-bytes')
  const hash = crypto.createHash('sha256').update(bytes).digest('hex')
  const name = names[platform]
  const signature = crypto
    .sign(null, signatureData(version, name, bytes.length, hash), privateKey)
    .toString('base64')
  const meta = JSON.stringify({
    version,
    files: {
      [name]: { sha256: hash, size: bytes.length, signature: variant === 'invalid' ? 'AAAA' : signature },
    },
  })
  const assets = ['updates.json', name].map((n) => ({
    name: n,
    state: 'uploaded',
    size: n === name ? bytes.length : meta.length,
    browser_download_url: 'https://github.com/DevilfrostNad/Roscherk/releases/download/v1.2.0/' + n,
    digest: 'sha256:' + hash,
  }))
  if (variant === 'redirect') assets[1].browser_download_url = 'https://invalid.example/file'
  if (variant === 'digest') assets[1].digest = 'sha256:0'
  let installs = 0,
    downloads = 0
  const events = []
  const u = new Updates({
    version: '1.1.0',
    dir,
    platform,
    publicKey,
    changed: (s) => events.push(s.phase),
    install: async (file, v) => {
      assert.equal(v, version)
      assert.deepEqual(await fs.readFile(file), bytes)
      installs++
    },
    get: async (url, signal) => {
      if (variant === 'offline') throw Error('offline')
      if (variant === 'cancel') {
        u.cancel()
        signal.throwIfAborted()
      }
      if (url.endsWith('/latest'))
        return Response.json({ tag_name: 'v' + version, assets, prerelease: variant === 'preview' })
      if (url.endsWith('updates.json')) return new Response(meta)
      assert.ok(url.endsWith(name))
      downloads++
      return new Response(
        variant === 'corrupt' ? Buffer.alloc(bytes.length) : variant === 'short' ? bytes.slice(1) : bytes,
      )
    },
  })
  await u.check()
  return { u, events, installs: () => installs, downloads: () => downloads, dir }
}
for (const platform of Object.keys(names))
  test('Signed update and cache on ' + platform, async (t) => {
    const { u, installs, downloads, events } = await simulate(t, platform)
    assert.equal(u.status.phase, 'ready')
    assert.ok(events.includes('downloading'))
    await u.check(true)
    assert.equal(downloads(), 1)
    assert.equal(installs(), 0)
    await u.install()
    assert.equal(installs(), 1)
  })
for (const variant of ['offline', 'cancel', 'redirect', 'invalid', 'digest', 'corrupt', 'short', 'preview'])
  test('Reject or skip ' + variant, async (t) => {
    const { u, installs, dir } = await simulate(t, 'win32', variant)
    assert.equal(
      u.status.phase,
      { offline: 'offline', cancel: 'idle', preview: 'current' }[variant] || 'integrity',
    )
    await u.install()
    assert.equal(installs(), 0)
    assert.deepEqual(await fs.readdir(dir), [])
  })
test('A changed download is rejected immediately before install', async (t) => {
  const { u, installs } = await simulate(t)
  await fs.writeFile(u.ready.dest, 'changed')
  await u.install()
  assert.equal(u.status.phase, 'integrity')
  assert.equal(installs(), 0)
})
