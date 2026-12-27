# Publishing a Roscherk update

The default updater reads the latest stable release of `DevilfrostNad/Roscherk`. It only accepts a higher `vMAJOR.MINOR.PATCH` tag. The application uses the public key in `studio/update-public.pem` to verify an Ed25519 signature over the version, exact filename, byte count and SHA-256 digest. The digest must also match GitHub's published asset digest. Only the package for the current platform is downloaded.

## Release checklist

1. Keep the existing private key outside this repository. An encrypted offline backup is recommended. Losing this key prevents installed clients from accepting a new release. Keep all private key material out of Git, logs and release attachments.
2. In `studio`, update the application version in both package files. Install dependencies with `npm ci --ignore-scripts`. Run `npm run test:updates`, `npm test`, and `npm run test:english` in a graphical session. Set `CHECK_LIVE=1` for the optional GitHub check.
3. Build both installers with `npm run package:win` and `npm run package:mac`. Put the final installers in `studio/release` on the signing machine. Finish any platform signing or notarization before the next step.
4. From `studio`, run `npm run sign:updates -- /path/to/private-key.pem`. This produces `updates.json` and `SHA256SUMS.txt` in `release`. Rebuild both files if either installer changes.
5. Create a draft release with the matching tag and commit. Attach exactly these four assets without renaming them. Publish the release as the latest stable version after verifying the file sizes and hashes.

| Asset | Purpose |
| --- | --- |
| `Roscherk-Setup-x64.exe` | Windows x64 NSIS installer |
| `Roscherk-macOS.dmg` | Universal macOS disk image containing Roscherk.app |
| `updates.json` | Version and signed metadata for both packages |
| `SHA256SUMS.txt` | Checksums for manual verification |

Use an earlier build with the same trusted public key to verify discovery and download. A copy of the previous Mac app is moved to the Trash on successful replacement. Read-only installs fall back to opening the verified disk image. The Windows installer starts only after the user selects **Install and restart**. The update signature is separate from Windows publisher certificates and Apple notarization.

## Independent builds

For a fork, change the repository constant in `studio/updates.cjs` to your own GitHub repository. Move the original public key out of your fork before running `npm run sign:updates -- /private/path/key.pem --init` once. Commit only the new **public** key. Existing installations trust the key they shipped with. A build with a different trust key requires a manual installation.
