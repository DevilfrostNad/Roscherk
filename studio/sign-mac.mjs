import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const file = 'release/mac-universal/Roscherk.app'
const dir = mkdtempSync(join(tmpdir(), 'roscherk-build-'))
const staged = join(dir, 'Roscherk.app')
const image = 'release/Roscherk-macOS.dmg'
const run = (bin, args) => execFileSync(bin, args, { stdio: 'inherit' })
// Cloud-managed directories can add Finder metadata. Prepare and sign
// a clean copy of this build and put it directly on the disk image.
try {
  run('ditto', ['--norsrc', '--noextattr', file, staged])
  run('codesign', ['--force', '--deep', '--sign', '-', staged])
  run('codesign', ['--verify', '--deep', '--strict', '--verbose', staged])
  symlinkSync('/Applications', join(dir, 'Applications'))
  run('hdiutil', [
    'create',
    '-ov',
    '-format',
    'UDZO',
    '-volname',
    'Roscherk',
    '-fs',
    'HFS+',
    '-srcfolder',
    dir,
    image,
  ])
  run('hdiutil', ['verify', image])
} finally {
  rmSync(dir, { recursive: true, force: true })
}
