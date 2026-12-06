# Install

Internal builds. macOS builds are ad-hoc signed (no Developer ID, no notarization).

Download installers from the [GitHub Releases page](https://github.com/meehow-halas/se-harness-desktop/releases). Pick the release for the version you were given. Test builds are marked prerelease. Asset names on the page use dots instead of spaces, for example `SE.Harness-<version>-arm64.dmg`.

## macOS (Apple Silicon)

1. Download `SE.Harness-<version>-arm64.dmg` and drag the app to `/Applications`.
2. Remove the quarantine flag once (the download is not notarized):

   ```bash
   xattr -dr com.apple.quarantine "/Applications/SE Harness.app"
   ```

3. Start the app. Check the signature with `codesign -dv "/Applications/SE Harness.app"`; it reports `Signature=adhoc`.

## Linux (x64)

- AppImage: download the `.AppImage` file from the release, then `chmod +x <file>.AppImage` and run it.
- deb: `sudo apt install ./se-harness-desktop_<version>_amd64.deb`.

Sessions need tmux 3.4 or newer on `PATH`. Ubuntu 24.04 ships a suitable version; check with `tmux -V`.

## Verifying a build from source

```bash
npm ci
npm run check:electron-dist
npm run dist:mac:dmg        # macOS
npm run dist:linux          # Linux
npm run check:packaged -- "release/mac-arm64/SE Harness.app/Contents/Resources/app.asar.unpacked"
npm run smoke:packaged -- "release/mac-arm64/SE Harness.app/Contents/MacOS/SE Harness"
```
