// Keep the signing key outside the project. Only update-public.pem ships with the app.
const { signatureData, digest, names } = require('../updates.cjs')
const crypto = require('node:crypto')
const path = require('node:path')
const fs = require('node:fs/promises')
const { version } = require('../package.json')
const root = path.resolve(__dirname, '..')
async function run() {
  const [keyName, option] = process.argv.slice(2)
  if (!keyName) throw Error('Provide a private key path outside the repository.')
  const keyFile = path.resolve(keyName)
  const repo = path.dirname(root)
  if (!path.relative(repo, keyFile).startsWith('..' + path.sep))
    throw Error('Keep private keys outside the repository.')
  const publicFile = path.join(root, 'update-public.pem')
  if (option === '--init') {
    const keys = crypto.generateKeyPairSync('ed25519')
    await fs.writeFile(keyFile, keys.privateKey.export({ format: 'pem', type: 'pkcs8' }), {
      mode: 0o600,
      flag: 'wx',
    })
    await fs.writeFile(publicFile, keys.publicKey.export({ format: 'pem', type: 'spki' }), { flag: 'wx' })
    return
  }
  const secret = crypto.createPrivateKey(await fs.readFile(keyFile))
  const shipped = crypto.createPublicKey(await fs.readFile(publicFile))
  const dir = path.join(root, 'release')
  if (!crypto.createPublicKey(secret).equals(shipped)) throw Error('Wrong signing key')
  const files = {}
  for (const name of Object.values(names)) {
    const file = path.join(dir, name)
    const { size } = await fs.stat(file)
    const sha256 = await digest(file)
    const data = signatureData(version, name, size, sha256)
    const signature = crypto.sign(null, data, secret).toString('base64')
    files[name] = { size, sha256, signature }
  }
  await fs.writeFile(path.join(dir, 'updates.json'), JSON.stringify({ version, files }, null, 2) + '\n')
  await fs.writeFile(
    path.join(dir, 'SHA256SUMS.txt'),
    Object.keys(files)
      .map((n) => files[n].sha256 + '  ' + n + '\n')
      .join(''),
  )
}
run().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
