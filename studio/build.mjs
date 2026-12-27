import { build } from 'esbuild'
import { cpSync, copyFileSync, mkdirSync, rmSync } from 'node:fs'
rmSync('dist', { recursive: true, force: true })
mkdirSync('dist')
await build({
  entryPoints: ['src/app.jsx'],
  bundle: true,
  format: 'esm',
  splitting: true,
  outdir: 'dist',
  loader: { '.woff2': 'file' },
  minify: true,
  legalComments: 'eof',
  define: { 'process.env.NODE_ENV': '"production"' },
})
copyFileSync('index.html', 'dist/index.html')
const pdf = 'node_modules/pdfjs-dist/'
for (const dir of ['standard_fonts', 'cmaps', 'wasm', 'iccs'])
  cpSync(pdf + dir, 'dist/' + dir, { recursive: true })
copyFileSync(pdf + 'build/pdf.worker.min.mjs', 'dist/worker.mjs')
rmSync('engine', { recursive: true, force: true })
mkdirSync('engine', { recursive: true })
await build({
  entryPoints: ['office.cjs'],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  outfile: 'engine/office.cjs',
  external: ['sharp', './wasm/loader.cjs'],
  plugins: [
    {
      name: 'wasm',
      setup(b) {
        b.onResolve({ filter: /wasm.loader$/ }, () => ({ path: './wasm/loader.cjs', external: true }))
      },
    },
  ],
})
cpSync('node_modules/@matbee/libreoffice-converter/wasm', 'engine/wasm', { recursive: true })
await import('./notices.mjs')
