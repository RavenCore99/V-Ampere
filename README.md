# V-Ampere

A local music and video player for CachyOS. The frameless Electron window uses a custom title bar with native window actions. Switch between tracks, albums, video and theater, or resize down to the compact transport.

## Install from GitHub

With [prerequisites](docs/install.md) installed and GitHub CLI signed in to an account that can read this private repository, run as your regular user.

```bash
gh api -H 'Accept: application/vnd.github.raw+json' 'repos/RavenCore99/V-Ampere/contents/install.sh?ref=V1' | bash
```

Open **V-Ampere** from the desktop menu. Drag in files or folders, use **Ctrl+O** to open files and **Ctrl+Shift+O** to watch another folder. Click the glass control in the title bar to adjust translucency. The compact button toggles a small player and restores the previous size.

## Development

Use Node.js 22.12+, npm, g++, pkg-config, libmpv headers, ffprobe and FFmpeg. On Linux filesystems with normal executable permissions use `npm ci`. On the development machine's mounted checkout use `bash scripts/setup-linux.sh` instead. It links cached dependencies from an executable filesystem.

- `npm run dev` builds the C++ helper and launches the desktop window with Vite.
- `npm test` checks the Phase 1 lighting calculations, builds all components, generates temporary FLAC and MKV fixtures and drives the real Electron renderer in an isolated profile. It uses a null audio output to avoid playing test tones.
- `npm run build` compiles the helper and renderer. Use `npm start` to launch the result.

## Playback architecture

The [main process](electron/main.cjs) owns the frameless window, local file dialogs and library. [Chokidar and FFmpeg](electron/library.cjs) watch XDG and custom paths, probe streams, and cache covers and thumbnails. The sandboxed [renderer](src/main.tsx) receives typed data through a [preload bridge](electron/preload.cjs).

[libmpv](native/player.cpp) decodes local files with automatic hardware decoding where available and software fallback. Audio stays in mpv. The embedded software render surface preserves aspect ratio with a 1280 × 720 ceiling. The renderer acknowledges each frame to bound queued pixel data. Higher resolution source files can play at this reduced presentation resolution.

Phase 3 covers ambient effects, equalization and conversion. The [design studies](mockups/stitch/README.md) include previews of these future tools.

[Roadmap](AGENT.md) · [VLC audit](docs/vlc/README.md) · [Lighting study](docs/lighting/README.md) · [Visual direction](assets/referencias_visuales/estetica.md)
