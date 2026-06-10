# ChomikBox MVP

Windows-only desktop mascot MVP built with Tauri v2, Rust, React 18, TypeScript, and Canvas 2D.

## MVP Scope

- Transparent frameless hamster window.
- Native window dragging and position persistence.
- Static tray icon with minimal menu.
- Drag and drop files onto the hamster.
- Dropped files are moved to `Desktop\\ChomikBox` with conflict-safe names.
- Windows event watcher for idle, typing, screenshot, and fullscreen hide/show.
- Procedural brown hamster placeholder until the AI-interpolated spritesheet pipeline is finished.

## Commands

```bash
npm run tauri:dev
npm run build
npm run tauri:build
npm run assets:extract
```

## Asset Pipeline

The extractor reads the original `.anim` Qt resource files and writes XML plus embedded JPEG payloads into `workbench/extracted-anim`.

Next manual/automated steps:

1. Pair `.p.jpg` color frames with `.a.jpg` alpha masks.
2. Compose PNG RGBA frames.
3. Interpolate/upscale to 60fps with AI.
4. Pack runtime spritesheets and update `public/assets/hamster/manifest.json`.
