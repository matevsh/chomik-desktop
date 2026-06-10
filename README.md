<h1 align="center">Chomik Desktop</h1>

<p align="center">
  A small, reactive desktop hamster that lives above your Windows workspace.
</p>

<p align="center">
  <img src="docs/images/base.png" height="300" alt="Chomik Desktop holding a camera" />
  &nbsp;&nbsp;
  <img src="docs/images/photo.png" height="300" alt="Chomik Desktop reacting to a screenshot" />
</p>

<p align="center">
  <a href="https://github.com/matevsh/chomik-desktop/actions/workflows/ci.yml"><img src="https://github.com/matevsh/chomik-desktop/actions/workflows/ci.yml/badge.svg" alt="CI status" /></a>
  <a href="https://github.com/matevsh/chomik-desktop/releases"><img src="https://img.shields.io/github/v/release/matevsh/chomik-desktop?include_prereleases" alt="Latest release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license" /></a>
</p>

> [!IMPORTANT]
> Chomik Desktop is alpha software. Features, configuration, and future public APIs may change before a stable release.

## Demo

<p align="center">
  <a href="https://youtu.be/LiMv_NtQATE">
    <img src="https://i.ytimg.com/vi/LiMv_NtQATE/hqdefault.jpg?sqp=-oaymwEmCOADEOgC8quKqQMa8AEB-AHUBoAC4AOKAgwIABABGCMgXSh_MA8=&amp;rs=AOn4CLAn-aacJuWnHWH5OgPKzcViwIA76A" width="720" alt="Watch Chomik Desktop demo" />
  </a>
</p>

## What it does

Chomik Desktop is a transparent, always-on-top desktop companion built with Tauri, Rust, React, TypeScript, and Canvas 2D.

- Reacts to typing activity, idle time, Print Screen, and fullscreen applications.
- Plays themed idle animations.
- Can be dragged around the desktop and resized from its lower-right corner.
- Remembers its last position and size.
- Accepts files and folders dropped directly onto the visible hamster.
- Moves dropped items to `Desktop\Chomik` and creates conflict-safe names.
- Hides automatically while another application is fullscreen.
- Falls back to a procedural hamster if the spritesheets cannot be loaded.

## Install

Windows is the only platform currently tested and distributed by the project.

1. Open the [latest GitHub release](https://github.com/matevsh/chomik-desktop/releases/latest).
2. Download the `.msi` or NSIS `.exe` installer.
3. Run the installer and start **Chomik Desktop**.

Release binaries are currently unsigned. Microsoft SmartScreen may display an "unrecognized app" warning until Windows code signing is configured. Only download builds from this repository's Releases page.

Tauri also supports macOS and Linux, so source builds may work there. Those platforms are not tested or supported yet, and the system activity watcher currently contains Windows-specific behavior.

## Usage

- Drag the visible hamster to move it.
- Hover the lower-right corner and drag the resize handle to change its size.
- Drop files or folders onto the hamster to move them into `Desktop\Chomik`.
- Use the tray icon to open the About dialog or quit the application.

> [!WARNING]
> Dropped items are moved, not copied. A cross-volume file move falls back to copy-then-delete. Do not use the hamster as a backup destination.

## Privacy

Chomik Desktop works locally and does not send telemetry or user data over the network.

The Windows watcher polls system state to detect:

- whether keyboard activity happened, without storing the pressed keys or typed text;
- whether the computer has been idle for more than 60 seconds;
- whether the Print Screen key was pressed, without taking or reading a screenshot;
- whether the foreground window covers its monitor, so the hamster can hide.

Dropped paths are processed locally by the Rust core. Settings are stored in:

```text
%APPDATA%\ChomikDesktop\config.json
```

The frontend is bundled locally and protected by a restrictive Tauri Content Security Policy.

## Development

### Prerequisites

- Windows 10 or Windows 11 for the tested development path
- [Node.js 24](https://nodejs.org/)
- [pnpm 11](https://pnpm.io/)
- [Rust stable](https://www.rust-lang.org/tools/install)
- Microsoft C++ Build Tools with **Desktop development with C++**
- Microsoft Edge WebView2 Runtime

See the official [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/) for detailed setup instructions.

### Setup

```powershell
git clone https://github.com/matevsh/chomik-desktop.git
cd chomik-desktop
corepack enable
pnpm install --frozen-lockfile
pnpm tauri:dev
```

### Commands

| Command | Purpose |
| --- | --- |
| `pnpm tauri:dev` | Run the desktop app in development mode |
| `pnpm build` | Type-check and build the frontend |
| `pnpm tauri:build` | Build Windows MSI and NSIS installers |
| `pnpm lint` | Run ESLint |
| `pnpm test` | Run frontend unit tests |
| `pnpm rust:test` | Run Rust unit tests |
| `pnpm check` | Run the complete local verification suite |

## Architecture

```text
src/
  hamster/        React controller, Canvas rendering, animation state machine
  tauriBridge.ts  Typed frontend-to-Rust IPC boundary
src-tauri/
  src/lib.rs      File moving, configuration, tray, window, system watcher
  capabilities/   Tauri permissions for the main window
public/assets/
  hamster/        Runtime manifest and spritesheets
tools/            Asset extraction, generation, cleanup, and icon scripts
```

The React frontend owns rendering and animation policy. Rust owns filesystem changes, persisted configuration, native window integration, the system tray, and Windows activity detection.

## Asset pipeline

The committed runtime assets are the manifest and spritesheets under `public/assets/hamster`. Intermediate extraction output is reproducible, belongs under the ignored `workbench/` directory, and is not required to build the application.

```powershell
pnpm assets:extract -- "C:\path\to\anim"
pnpm assets:build -- "C:\path\to\anim"
pnpm assets:cleanup:preview
```

Only contribute assets that you created or have permission to redistribute under the project's MIT license. Include provenance and licensing information in the pull request.

## Roadmap

- Public API for triggering named animations.
- Notification API with speech bubbles and hamster reactions.
- Integrations that handle dropped files, including Google Drive uploads.
- Additional context-aware animations and activity sources.
- User-facing settings for sounds, destinations, and integrations.
- Tested macOS and Linux support.
- Signed Windows releases and automatic updates.

The roadmap describes direction, not a compatibility promise. See [Issues](https://github.com/matevsh/chomik-desktop/issues) for accepted work.

## Contributing

Bug reports, feature proposals, documentation improvements, and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md) before participating.

For security issues, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## License

Chomik Desktop, including its code, documentation, and repository assets, is available under the [MIT License](LICENSE).
