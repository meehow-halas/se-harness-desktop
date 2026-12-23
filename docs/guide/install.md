# Install

Internal builds. macOS builds are ad-hoc signed (no Developer ID, no notarization).

Download installers from the [GitHub Releases page](https://github.com/meehow-halas/se-harness-desktop/releases). Pick the release for the version you were given. Test builds are marked prerelease. Asset names on the page use dots instead of spaces, for example `SE.Harness-<version>-arm64.dmg`.

## From a source checkout

Needs Node.js 22 and tmux (see [Development](development.md#prerequisites)). One command detects the OS, builds the app and installs it:

```bash
npm ci
```

```bash
npm run install:app
```

| OS | What it does |
|----|--------------|
| macOS (arm64) | Builds the app and copies it to `/Applications/SE Harness.app`, replacing an installed one. Quit SE Harness first; the command refuses while it runs from `/Applications` or from `release/`. |
| Linux (x64, arm64) | Builds the deb for this machine and installs it with `sudo apt-get install`, so it asks for your password. |

The command is `install:app`, not `install`: `npm install` is npm's own command for dependencies.

The sections below install a downloaded release instead.

## macOS (Apple Silicon)

1. Download `SE.Harness-<version>-arm64.dmg` and drag the app to `/Applications`.
2. Remove the quarantine flag once (the download is not notarized):

   ```bash
   xattr -dr com.apple.quarantine "/Applications/SE Harness.app"
   ```

3. Start the app. Check the signature with `codesign -dv "/Applications/SE Harness.app"`; it reports `Signature=adhoc`.

## Linux (Ubuntu 24.04 or 26.04 LTS, GNOME, x64 and arm64)

The supported Linux targets are Ubuntu 24.04 LTS (GNOME on Wayland or Xorg) and Ubuntu 26.04 LTS (GNOME on Wayland; 26.04 has no GNOME Xorg session). Other distributions and desktops are not tested. The package is a deb only; there is no AppImage.

Download the deb for your machine from the release, then install it with apt so the dependencies are pulled in:

```bash
sudo apt install ./se-harness-desktop_<version>_amd64.deb   # x64
sudo apt install ./se-harness-desktop_<version>_arm64.deb   # arm64 (for example Ubuntu on Apple Silicon)
```

The deb depends on `tmux (>= 3.4)` and `netcat-openbsd`, and on the GTK, notification, NSS, keyring and accessibility libraries that Electron needs. apt installs them with the package. Ubuntu 24.04 (tmux 3.4) and 26.04 (tmux 3.6a) both ship a suitable tmux; check with `tmux -V`.

The installed app runs with the Chromium sandbox on. The package installs its AppArmor profile, so do not add `--no-sandbox`.

## Verifying a build from source

```bash
npm ci
npm run check:electron-dist
npm run dist:mac:dmg        # macOS
npm run dist:linux          # Linux
npm run check:packaged -- "release/mac-arm64/SE Harness.app/Contents/Resources/app.asar.unpacked"
npm run smoke:packaged -- "release/mac-arm64/SE Harness.app/Contents/MacOS/SE Harness"
```
