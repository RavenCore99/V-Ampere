# V-Ampere

A music and video player for CachyOS. The frameless Electron window uses a custom title bar with native window actions. Switch between tracks, albums, video and theater, or resize down to the compact transport.

## Install from GitHub

Run this line in a CachyOS terminal as your regular desktop user. [Installation details](docs/install.md)

```bash
curl -fsSL --proto '=https' --connect-timeout 15 --retry 3 "https://raw.githubusercontent.com/RavenCore99/V-Ampere/V1/install.sh?v=$(date +%s)" | bash
```

Open **V-Ampere** from the desktop menu. Drag in files or folders, use **Ctrl+O** to open files and **Ctrl+Shift+O** to watch another folder. Click the glass control in the title bar to adjust translucency. The compact button toggles a small player and restores the previous size.

## Appearance and playback

Open **Ajustes** in the title bar to choose a skin, follow the system color scheme, change the player layout, show the title over media or set interface sound volume. The default is Cyber-Prism with system colors, floating controls and the normal playback title hidden. Choose **Clásico** to restore the full-width transport. Each album uses its own cover palette when available.

**Inicio** shows unfinished local videos and recent music. Resume restores the confirmed audio and subtitle selections. **Empezar de nuevo** starts at zero. Music starts at the beginning, with the original queue for albums. **Ajustes → Borrar historial** clears the local history. Direct URLs stay out of history.

In the windowed audio visualizer, playback controls fade after three seconds. Hover over the bottom bar or pause to reveal them. Move to the left edge for navigation or linger at the middle of the right edge to preview the queue. Use the queue button to keep it open.

In windowed theater, hover over the upper-right controls or tab to them to reveal **Audio**, **CC** and chapters. Their keyboard shortcuts also show the menus briefly. A video thumbnail lifts, centers and expands over 1.57 seconds. Stopping playback or reaching the end of the queue returns the video to its tile over 1.15 seconds. Reduced motion skips both animations. Set preferred languages in **Ajustes**. Hover over the timeline for the time, chapter title and a local preview where available.

The six backgrounds include **Nocturno CRT**, a 12-second loop with moving raindrops, warm lamplight, CRT reflections and changing facial expressions. The audio visualizer hides the wallpaper and carries the cover palette across the stage and transport. Video takes priority over theme animation. A luminous orb sends waves to both sides, driven by the audio spectrum. Bass pulses the cyan core, mids bend violet ribbons and treble sparks pink highlights. On pause, the orb and waves slow together over 2.4 seconds and the cover recedes. On resume, they accelerate over 1.2 seconds. Songs fade out and back in over 280 ms each way. Screen readers can still read all three levels. Album pages adapt to available space and show the full cover, including widescreen art. The five-second launch sequence follows your current theme. Click or press a key to skip it. Reduced motion skips the intro and keeps the backgrounds static.

**Ajustes → Crossfade de audio** sets the overlap between local songs from 0 (off by default) to 12 seconds. It works for automatic queue advances and manual track changes. Short tracks use a shorter overlap. Videos and network streams are excluded.

**Imágenes** lists your Pictures folder and its subfolders. Use **Añadir** to remember another folder, select a thumbnail to edit it, and press Escape to return to the gallery. Use **Abrir** for a single file.

In **Ajustes → Fondo propio**, choose a JPEG, PNG or WebP. Use 2560 × 1440 (16:9) with the subject near the center. The background fills the window and crops at the edges. V-Ampere stores an optimized copy locally and adapts the light and dark interface palettes. Choosing a built-in theme removes the saved copy. During playback, album art and video edges drive the ambient lighting.

| Keys | Action |
| --- | --- |
| Space, F, M, S | Play or pause, fullscreen, mute, stop |
| P, N, R, L | Previous, next, shuffle, cycle repeat |
| Left / right | Seek 5 seconds, or 3 with Shift, 10 with Alt, 60 with Ctrl, 300 with Ctrl+Alt |
| Up / down, Home | Adjust volume, return to start |
| Ctrl+L, Ctrl+E, Ctrl+R | Queue, equalizer, converter |
| Ctrl+F, Ctrl+O, Ctrl+Shift+O | Search, open file, open folder |
| Ctrl+N, Shift+S, E | Open a direct HTTP(S) media address, save the video frame as PNG, step one frame |
| Ctrl+I, Ctrl+J, Ctrl+P | Media information, live codec details, settings |
| Page Up, Page Down | Previous or next chapter |
| B, V | Cycle audio or subtitles, including subtitles off |
| J / K, G / H | Decrease / increase audio or subtitle delay by 50 ms |
| Escape, Ctrl+Q | Dismiss the active panel or fullscreen, quit |

Audio and CC indicators briefly show the confirmed track or delay. Use **Ajustes → Pistas y sincronización** for direct selection. Network playback uses direct media URLs, excludes embedded credentials and does not add addresses to the library. PNG captures use the rendered resolution, including subtitles without the app controls.

Double-click the media to toggle fullscreen. Interface sounds begin after the first user interaction and can be muted independently.

## Lighting and tools

- Select **Modo claro** or **Modo oscuro** in the title bar. The selection and equalizer settings persist locally. In theater or fullscreen, move the pointer to the left edge to reveal navigation.
- Open **Ecualizador** to adjust the preamp and ten bands. Select a slider to edit its frequency and Q. Clear **Activo** to bypass the filter. These settings affect playback only.
- Use **Ctrl+R** or **Convertir** to add files, select the destination and export MP4, MKV, WebM, MP3, FLAC, Opus or WAV. Automatic encoding tries compatible hardware before CPU fallback. Duplicate names receive a numeric suffix. Closing the panel keeps the batch running. Closing the app cancels unfinished jobs.

## Development

Use Node.js 22.12+, npm, g++, pkg-config, mpv, libmpv headers, ffprobe and FFmpeg. On Linux filesystems with normal executable permissions use `npm ci`. On the development machine's mounted checkout use `bash scripts/setup-linux.sh` instead. It links cached dependencies from an executable filesystem.

- `npm run dev` builds the C++ helper and launches the desktop window with Vite.
- `npm test` builds all components, checks palettes and lighting, measures ten equalizer bands with mpv, probes seven exports and drives the Electron renderer with generated FLAC, MKV and MP4 media in an isolated profile. Test tones go to files or a null output.
- `npm run build` compiles the helper and renderer. Use `npm start` to launch the result.

## Playback architecture

The [main process](electron/main.cjs) owns the frameless window, local file dialogs and library. [Chokidar and FFmpeg](electron/library.cjs) watch XDG and custom paths, probe streams, and cache covers and thumbnails. The sandboxed [renderer](src/main.tsx) receives typed data through a [preload bridge](electron/preload.cjs).

[libmpv](native/player.cpp) decodes local files with automatic hardware decoding where available and software fallback. Audio stays in mpv. The embedded software render surface preserves aspect ratio. On Wayland, local cinema-rate video (23.97–24 fps) can use up to 1920 × 1080, depending on viewport and dropped frames. Other rates use the 1280 × 720 compatibility path. Set `V_AMPERE_VIDEO=720` to force it. See [measurements and limits](docs/playback/README.md). The renderer acknowledges each frame to bound queued pixel data.

The [lighting engine](docs/lighting/README.md) samples video edges and album covers. A bounded FFmpeg audio stream feeds a silent Web Audio analyser synchronized to mpv. The [converter](electron/export.cjs) runs separately from playback. See the [design studies](mockups/stitch/README.md) for the original references.

[Roadmap](AGENT.md) · [VLC audit](docs/vlc/README.md) · [Lighting study](docs/lighting/README.md) · [Visual direction](assets/referencias_visuales/estetica.md)
