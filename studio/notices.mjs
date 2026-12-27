import fs from 'node:fs'
const deps = [
  'react',
  'react-dom',
  'scheduler',
  '@fontsource-variable/manrope',
  'lucide-react',
  '@matbee/libreoffice-converter',
  'zod',
  'pdfjs-dist',
  'pdf-lib',
  '@pdf-lib/standard-fonts',
  '@pdf-lib/upng',
  'jszip',
  'pako',
  'lie',
  'immediate',
  'setimmediate',
  'readable-stream',
  'core-util-is',
  'inherits',
  'isarray',
  'safe-buffer',
  'process-nextick-args',
  'string_decoder',
  'util-deprecate',
  'pdf-lib/node_modules/tslib',
  'electron',
]
let out =
  'Росчерк / Open source software notices\n\nLibreOffice (WebAssembly). The Document Foundation and contributors.\nSources: https://www.libreoffice.org/about-us/source-code/\nLibreOffice WASM Document Converter 2.7.2 (MPL 2.0)\nhttps://github.com/matbeedotcom/libreoffice-document-converter\nhttps://www.npmjs.com/package/@matbee/libreoffice-converter/v/2.7.2\nhttps://www.mozilla.org/MPL/2.0/\n\n'
for (const dep of deps) {
  const f = 'node_modules/' + dep + '/'
  if (!fs.existsSync(f + 'package.json')) continue
  const pkg = JSON.parse(fs.readFileSync(f + 'package.json', 'utf8'))
  const license = fs.readdirSync(f).find((p) => /^(licen[sc]e|copying)(\.md|\.txt|\.markdown)?$/i.test(p))
  out += '\n\n' + pkg.name + ' ' + pkg.version + ' / ' + pkg.license + '\n'
  if (license) out += fs.readFileSync(f + license, 'utf8')
}
fs.writeFileSync('engine/THIRD_PARTY_NOTICES.txt', out)
