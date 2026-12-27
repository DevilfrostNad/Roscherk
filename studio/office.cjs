// One disposable process for each conversion. The office engine runs in WASM.
const { createConverter } = require('@matbee/libreoffice-converter')
async function convert(bytes, inputFormat, outputFormat) {
  // The WASM runtime stores the virtual process name in a byte-only environment.
  // Never send the actual executable path (which may contain non-Latin characters).
  const loader = require('@matbee/libreoffice-converter/wasm/loader')
  const office = await createConverter({
    wasmLoader: { createModule: (options) => loader.createModule({ ...options, thisProgram: '/office' }) },
  })
  const options = { inputFormat, outputFormat }
  if (inputFormat.startsWith('xls') && outputFormat === 'pdf')
    options.filterOptions = JSON.stringify({ SinglePageSheets: { type: 'boolean', value: 'true' } })
  const output = await office.convert(new Uint8Array(bytes), options)
  return Uint8Array.from(output.data)
}
if (process.parentPort) {
  process.once('uncaughtException', (e) => {
    process.parentPort.postMessage({ error: String(e.message || e).slice(0, 200) })
  })
  process.parentPort.once('message', async ({ data }) => {
    try {
      process.parentPort.postMessage({ bytes: await convert(data.bytes, data.from, data.to) })
    } catch (e) {
      process.parentPort.postMessage({ error: String(e.message).slice(0, 200) })
    }
  })
} else {
  const fs = require('node:fs')
  const [src, dest] = process.argv.slice(2)
  convert(fs.readFileSync(src), src.split('.').pop(), dest.split('.').pop())
    .then((bytes) => {
      fs.writeFileSync(dest, bytes)
      process.exit(0)
    })
    .catch((e) => {
      console.error(e)
      process.exit(1)
    })
}
