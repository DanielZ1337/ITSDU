# ITSDU

In Privacy settings, users can optionally share coarse app-health statistics and
separately choose to keep up to 100 finished downloads on their device. Health
reporting is off by default and sends event categories, an installation ID, app
version and OS; it does not send course, file or account content. Broad aggregate
statistics can be public, while detailed breakdowns remain private. The existing
startup installation ping is separate. Saved download history stays local and can
be cleared by turning the setting off or clearing finished downloads.

**Unofficial** desktop application for interacting with itslearning.

## Features
- **Streamlined Course Navigation:** Quickly access courses and assignments.
- **Quick Resource Management:** Easily find, download, and open resources.
- **Instant Notifications:** Receive real-time updates and announcements.
- **Personalized Dashboard:** Customize the dashboard to display important information.
- **Offline Access:** Access previously loaded materials without an internet connection.
- **User Settings:** Customize notification preferences and interface settings.
- **Performance Enhancements:** Optimized for faster load times and smoother interactions.

## Installation
1. Clone the repository:
```bash
git clone https://github.com/DanielZ1337/itsdu.git
```
2. Navigate to the project directory:
```bash
cd itsdu
``` 
4. Install dependencies:
```bash
npm install
```

## Usage
Run the application in development mode (Node 22.12+ or 24):

```bash
npm run dev
```

Develop without an itslearning account against the local mock API (see the `itslearning-mock-api` repo, expected as a
sibling folder or set `ITSLEARNING_MOCK_DIR`):

```bash
npm run dev:mock
```

## Scripts
| Script | Purpose |
| --- | --- |
| `npm run dev` / `dev:mock` | Development (real site / mock API) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run check` / `lint` / `format` | Biome |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Builds with the mock allowed by the CSP and runs the Electron end-to-end tests (needs the mock repo and a desktop) |
| `npm run build` | Renderer + Electron bundles only |
| `npm run package` / `package:dir` | electron-builder (installers / unpacked folder) |
| `npm run win` / `mac` / `linux` / `release:*` | Build + package (+ publish for `release:*`) |

`ITSDU_PERF=1` prints startup timing marks from the main process. More in `docs/modernization/`.

## Release recovery

A version change pushed to `main` starts the Release workflow, which verifies the
app before creating the tag and publishing installers. If that push did not start
the workflow, run it manually against `main` with the exact version in
`package.json`:

```bash
gh workflow run release.yml --ref main -f version=0.3.0
```

The manual run uses the same verification and existing tag-safety checks as the
automatic release. GitHub Actions must be available on the repository.

## macOS installer and updates

From the release after 0.3.0, macOS has one installer: `ITSDU-Mac-{version}-universal-Installer.dmg`.
It runs natively on both Intel and Apple silicon Macs, so there is no chip to pick.
It replaces the earlier Intel-only `x64` `.dmg` and Apple-silicon-only `arm64` `.pkg`,
which made it easy to download the wrong file. The universal `.dmg` is roughly twice the
size of a single-chip build (about 250 MB instead of 125 MB).

Updates still come from the per-chip `ITSDU-Mac-{version}-x64-Installer.zip` and
`ITSDU-Mac-{version}-arm64-Installer.zip` listed in `latest-mac.yml`. electron-updater
picks the arm64 zip on Apple silicon and the x64 zip on Intel, so updates stay small.
After its first update a universal install becomes a single-chip install for that Mac.
Keep those zip names as they are: differential updates find the previous version's
blockmap by file name. `tests/mac-release-assets.test.ts` pins both rules, and the
release workflow checks the built `.dmg` contains both architectures.

Downloads table for the release notes:

| Platform | File |
| --- | --- |
| Windows | `ITSDU-Windows-{version}-Setup.exe` |
| macOS (Intel and Apple silicon) | `ITSDU-Mac-{version}-universal-Installer.dmg` |
| Linux | `ITSDU-Linux-{version}.AppImage` or `ITSDU-Linux-{version}.deb` |

## Build
How to build and run production application:

1. Build application

Linux:
```bash
npm run linux
```

Windows:
```bash
npm run win
```

macOS:
```bash
npm run mac
```

2. Run the application
- Built application will be in ```/releases/v{version}```
- Run setup executable.
- Executable for running without installing will be in ```{platform}-unpacked```

## Contributing
1. Fork the repository
2. Create a new branch (git checkout -b feature-branch)
3. Commit your changes (git commit -m 'Add new feature')
4. Push to the branch (git push origin feature-branch)
5. Create a new Pull Request

## License
This project is licensed under the MIT License. See the [LICENSE](https://github.com/DanielZ1337/ITSDU/blob/main/LICENSE) file for details.

## More Information
For detailed features and release notes, visit the [official site](https://itsdu.danielz.dev) and [releases page](https://itsdu.danielz.dev/releases)

## Note
ITSDU is in no way affiliated with itslearning.
