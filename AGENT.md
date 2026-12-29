# Project Master Blueprint: Next-Gen CachyOS Multimedia Player | Pilar Name: V-Ampere

## 1. Project Overview & Core Philosophy
A high-performance, native-feeling desktop multimedia suite engineered specifically for **CachyOS (Arch Linux)**. This application fuses the uncompromising codec versatility and transcoding power of **VLC** with the radical, skinnable customization ethos of **Winamp**, wrapped in an ultra-modern, hardware-accelerated UI featuring Apple Music-inspired dynamic color extraction and YouTube-style ambient lighting.

* **Target OS:** CachyOS (Arch Linux) — optimized for Wayland/X11, PipeWire/PulseAudio, and VA-API/NVDEC hardware acceleration.
* **Core Inspiration:** VLC (Engine & Tools) + Winamp (Theme Engine) + Apple Music (Audio UI) + YouTube Ambient Mode (Video Dynamic Lighting). URL from Extension for Dynamic Lightning: https://chromewebstore.google.com/detail/ambient-light-for-youtube/paponcgjfojgemddooebbgniglhkajkj?hl=es-419
* **Design System Reference Path:** `[/mnt/games/Projects/Repos/V-Ampere/assets/referencias_visuales/estetica.md]`
* **Visual Assets Reference Directory:** `./assets/
* **Dynamic Lightning Engine** should be applyed into all app visualization when multimedia is running. The fonts do addapt on all types of colors depending of Dynamic Lightning Engine.
  - Scroll action **only** approve on settins panel if is necesary. this is for a desing decition.

---

## 2. Recommended Tech Stack & Architecture
To achieve 60–120 FPS fluid animations, liquid glass shaders, and universal codec playback without memory bloat, the application will utilize a decoupled **Electron + Native Media Backend** architecture:

* **Application Shell:** Electron (configured with frameless window, custom titlebar, and Wayland/X11 transparency flags `--enable-transparent-visuals`).
* **Frontend & State:** React 19 + TypeScript + Vite + Zustand (for zero-overhead reactive state).
* **Styling & Liquid Glass Engine:** Tailwind CSS + Custom CSS Variables + WebGL/Canvas2D shaders for real-time backdrop blur and dynamic color bleeding.
* **Animation Engine:** Framer Motion (layout transitions, micro-interactions, multi-frame responsive morphing) + Web Audio API (`AnalyserNode` for 60fps audio-reactive visualizers).
  - FPS animations for **Dynamic Lightning Engine** must be adaptative depending of video FPS. 
* **Core Media & Transcoding Engine (CRITICAL):** 
  * **Playback:** `libmpv` (via Node FFI / native C++ addon or headless IPC socket) or embedded `FFmpeg` + WebCodecs/Custom Canvas renderer. *Note: `libmpv` is strongly recommended over standard HTML5 `<video>` to guarantee native Arch/CachyOS hardware decoding (`hwdec=auto-safe`) and support for MKV, FLAC, DSD, HEVC, AV1, and multi-track subtitles.*
  * **Transcoding & Export:** Native system `ffmpeg` binary wrapper for VLC-style format conversion, compression, and audio extraction.

---

## 3. Agent Operational Rules, MCPs & Sub-Agent Delegation
The autonomous coding agent executing this plan must adhere to the following workflow constraints:

**Subagente 1 (UI, Temas y Paneles VLC) ****`gpt-6.2-sol`** 
**Subagente 2 (Visión, Brave y Mockups) ****`gpt-6.1-terra`**
* **Version Control & Authorization:** 
  * Managed via Git & GitHub on a single active branch: **`V1`**.
  * **Explicit Authorization:** Project owner (**Raven**) has granted full permission to stage, commit, and push directly to branch `V1` upon completing milestones.
* **Sub-Agent Limit:** Deploy a **maximum of 2 concurrent sub-agents** (e.g., *Sub-Agent 1: Core Media/IPC & File Scanner*, *Sub-Agent 2: UI/Shaders & Theme Engine*).
* **Mandatory MCP & Skill Integrations:**
  1. **REA MCP:** Inspect local system binaries, analyze how VLC is configured/behaving on the host CachyOS machine, and verify system paths (`~/Music`, `~/Videos` or localized equivalents like `~/Música`, `~/Vídeos`).
  2. **Environment Inspection (Brave Browser):** Launch or attach to Brave Browser on the host PC, navigate to YouTube, play a high-contrast video, and observe the active **Dynamic Lighting browser extension** for several seconds to capture its exact color-sampling radius, transition easing, and bleed intensity.
  3. **Stitch MCP:** Generate and iterate on UI mockups before writing production frontend code.
  4. **ImageGen Skill:** Generate high-resolution, cohesive visual assets, custom app logos, theme backgrounds, and character renders.
  5. **Development Skills:** Utilize specialized frontend/architecture skills for clean, modular TypeScript and C++/Rust native bindings.
  6. **MANDATORY:** you should use:
  - **Design System Reference Path:** `[/mnt/games/Projects/Repos/V-Ampere/assets/referencias_visuales/estetica.md]`
* **Visual Assets Reference Directory:** `./assets/`
  this is the core of desing of my own personality.
* **Dynamic Lighting Engine** is a **MANDATORY** for desing and core app visualization.

---

## 4. Core Functional Modules

### 4.1. Custom Frameless Window & Multi-Frame Adaptive UI
* **Custom Titlebar:** 100% custom chrome. Top-right window controls (Minimize, Maximize/Restore, Close) paired with quick-access tool shortcuts (Equalizer, Converter, Theme Switcher, Always-on-Top) referencing icons in `./assets/`.
* **Multi-Frame Adaptive Layout:** Fluid responsive architecture that dynamically morphs from a full-screen theater/library view down to a compact **Winamp-style Mini-Player / Micro-Bar** when resized to minimal dimensions, keeping playback controls and dynamic lighting intact.
* **Splash Intro & Branding:** Custom vector/raster logo generated via `ImageGen`, integrated into `.desktop` Arch entry, taskbar icon, and a non-blocking, hardware-accelerated animated boot sequence.

### 4.2. Liquid Glass & Dynamic Lighting Engine
* **Adjustable Liquid Glass Slider:** Global UI translucency controller (`0%` = solid matte surface -> `100%` = pure refractive frosted glass with dynamic backdrop blur).
* **Audio Dynamic Lighting (Apple Music Mobile Style):** Extracts dominant and accent color palettes from embedded album art in real time. Renders a full-screen, multi-layered mesh gradient background that pulses and shifts rhythmically using FFT frequency data from the audio stream.
* **Video Dynamic Lighting (YouTube Ambient Extension Style):** Real-time edge-pixel sampling from the active video frame buffer, casting smooth, low-latency ambient color glow across the surrounding UI chrome outside the video viewport.

### 4.3. Media Library, Scanning & Drag-and-Drop
* **Native XDG Directory Watcher:** Automatically indexes standard user directories (`~/Music`, `~/Videos`, and localized variants) via `chokidar` with instant metadata parsing (`music-metadata` / `ffprobe`).
* **Custom Paths & Drag-and-Drop:** Users can add/remove custom watch folders or drag-and-drop individual files/folders anywhere onto the window for instant playback or library ingestion.
* **Dual-Domain Organization:**
  * **Audio Hub:** Split into *Albums* (grid view with dominant-color hover effects) and *Loose Tracks / Singles* (fast virtualized list).
  * **Video Hub:** Theater grid with auto-generated thumbnail previews, resolution/codec badges (e.g., `4K HDR`, `AV1`, `FLAC`), and resume-playback timestamps.

### 4.4. Custom Native-Feel Player Controls & VLC Power Panels
* **100% Custom Controls:** Bespoke Play, Pause, Stop, Loop (Off/One/All), Shuffle, Volume, and Queue drawer.
* **Liquid Glass Scrubber:** Custom animated timeline slider with waveform/chapter preview and refractive glass thumb that adapts its tint to the active media.
* **VLC-Inspired Utility Panels:**
  * **Media Converter & Exporter:** GUI wrapper around `ffmpeg` supporting batch conversion (MP4, MKV, WebM, MP3, FLAC, Opus, WAV), bitrate control, resolution scaling, and hardware-accelerated encoding.
  * **Audio/Video Effects:** 10-band Parametric Equalizer, Compressor, Spatializer, and Video Color/Crop adjustments.
  * **Media Information & Codec Inspector:** Real-time bitrate, frame drops, audio sample rate, and stream details.

### 4.5. Interaction Polish: Shimmer Loaders & UI Haptics
* **AI-Style Shimmer Loaders:** Soft, organic skeleton loaders with smooth light-sweep animations during library indexing, waveform generation, and transcoding.
* **Subtle UI Haptics:** Ultra-low-latency synthesized or sampled micro-audio cues (subtle clicks, soft whooshes, glass taps) triggered on hover, toggle, and slider snap, with a dedicated volume/mute toggle in settings.
* **Video Ergonomics & Shortcuts:** Left double-click toggles fullscreen; full keyboard shortcut mapping matching VLC standards (`Space` Play/Pause, `F` Fullscreen, `M` Mute, `Arrow Keys` Seek/Volume, `Ctrl+R` Convert).

---

## 5. Theme Engine & Base Skin Pack (Winamp Legacy)
A hot-swappable theme engine controlling color tokens, glass refraction, typography, button geometry, and background character/artwork overlays. **5 distinct launch themes** must be created using `ImageGen`:

1. **CachyOS Cyber-Prism (Default):** Deep obsidian glass, electric teal/cyan accents, subtle geometric wave shaders.
2. **Retro-Winamp 2099:** Industrial brushed metal, neon green/amber LED typography, tactile beveled controls.
3. **Midnight Anime Lo-Fi:** Cozy nocturnal palette, custom `ImageGen` anime character illustration in the corner frame, warm violet/peach ambient lighting.
4. **Solaris Minimalist:** Ultra-clean frosted alabaster glass, soft pastel gradients, typography-first Apple Music aesthetic.
5. **Abyssal Synthwave:** Deep magenta/indigo dark mode, retro-grid horizon assets, high-reactivity audio pulse bars.

---

## 6. Phased Execution Roadmap (Branch: `V1`)

> **Checklist Tracking Rule (MANDATORY):** Mark a task checkbox as completed (`- [x]`) **ONLY when the task is genuinely implemented, functional, and verified** in the codebase. Never check off items that are merely planned, partially stubbed, or still in progress.

### Phase 1: Environment Discovery & Mockups
- [x] Run REA MCP to audit host CachyOS media libraries, PipeWire, and VLC installation. [Local evidence](docs/vlc/README.md)
- [x] Inspect YouTube dynamic lighting behavior in Brave Browser using my PC or using chatgpt extension on Brave open browser by User, so check the main Brave app and don't open a new tab of brave. [Measurements](docs/lighting/README.md)
- [x] Generate visual assets/logo via `ImageGen` and create structural UI mockups via `Stitch MCP`. [Brand](assets/brand/) · [Mockups](mockups/stitch/README.md)
- [x] *Git Checkpoint:* Commit initial architecture, assets, and scaffold to `V1`. Verified in `4c19268`.

### Phase 2: Electron Shell, Window Chrome & Media Engine
- [x] Build custom frameless window, multi-frame responsive container, and Liquid Glass slider.
- [x] Integrate `libmpv` / `ffmpeg` backend for universal audio/video playback and XDG folder scanning.
- [x] *Git Checkpoint:* Commit working playback core and file scanner to `V1`. Verified in `06ed247` with [playback and window tests](scripts/smoke.cjs).
- [x] Before Phase 3, run the Phase 2 playback tests.

### Phase 3: Dynamic Lighting, Audio Visualizers & VLC Panels
- [x] Implement real-time album-art color extraction + Web Audio API sync.
- [x] Implement video edge-sampling ambient glow. [Implementation and tests](docs/lighting/README.md)
- [x] Show embedded cover art when opening an album. [Electron test](scripts/smoke.cjs)
- [x] Add animations in static views on app, in sound icon give animation fluid based on sound
- [x] Mejorar el slider de reproduccion, al adelantar pistas de video no se realiza correctamente a la primera y esta fallando algunas veces el reproducir videos segun la duracion. Lo ideal es que se pueda reproducir videos de cualquier duracion sin perdidas o cortes o fallos de la app.
- [x] El motor de dynamic lighning debe abarcar toda la app por completo, tal como se indico a la hora de visualizar la extension en Brave, se debe aplicar todo dynamic lignignt en toda la app cuando se reproduce contenido.
- [x] el texto y fuentes debe estar visible siempre sin importar los colores que pasen en dynamic lightning
- [x] Crear un motor de colores hexadecimales que permita ser usado para dynamic lighning para permitir millones de colores de tonos mas claros a tonos mas osc
- [x] Agregar el modo claro a la app y dynamic Lighning debe permanecer visible incluso en tema claro y adaptable la fuente.
- [x] Incorporar mejoras sustanciales a todo el motor de Dynamic Ligning, inspirado y re adaptado a la app basado en el plugin que se meciona en Brave. Usar el PC para re chequear.
- [x] el sidebar izquierdo de opciones podria auto ocultarse para que se pueda visualizar mejor el contenido en full pantalla, solo basta con pasar el cursor para que se despliegue y si se quita el cursor, se vuelve a plegar. ese tipo de animaciones quiero para preservar la visualiacion del reproductor en audio y video.
- [x] Build VLC-inspired Export/Transcode panel and 10-band Equalizer, necesito todo funcionando al 100%.
- [x] *Git Checkpoint:* Commit lighting engine and transcoding tools to `V1`. Verified in `55a316d`.
	- Resultado esperado. Motor de dynamic lighning funcionando al 100% con cualquier video con cualquier paleta de colores con las pistas de audio y sincronizado al 100%.
- [x] Before Phase 4, run audio and video playback tests. [Phase 3 results and limits](docs/lighting/README.md#verificación-de-la-fase-3)

### Phase 4: Theme Pack, Haptics, Shimmer Loaders & Polish
- [x] Implement the 5 distinct themes with `ImageGen` assets.
- [x] Mejorar el reproductor en pantalla normal de reproduccion (no completa), el ocultar el titulo del contenido y el reproductor debe captar dynamic lightning, debe ser el reproductor inferior practicamente parte del dynamic lightning, a la vez que podemos cambiar el diseño al estilo Apple Music (ver carpeta referencias/)
- [x] Para el apartado de albums, como se mencionaba, al igual que apple music, al abrir el album, debera mostrarse toda esa seccion tomando los colores fuertes de la portada para ambientar esa seccion del album, debe aplicar a todos los temas, fuentes adaptativas y aplicar a temas claro y oscuro
- [x] hacer que el tema global sea adaptativo en funcion al sistema del usuario
- [x] Mejorar rasgos generales de dynamic Lightning para que agarre bien los colores en base a los frames en 360 grados (usar el navegador de brave como indica el inicio del documento y probar con videos diferentes para tomar bien referencias.) [Brave y proyección local](docs/brave-check.md)
- [x] Add AI shimmer loaders, UI haptic sound effects, boot intro animation, and full VLC keyboard shortcuts.
  - [x] Shimmer de indexación, espectro y conversión, sonidos de interfaz, intro y atajos de §4.5. [Pruebas de Electron](scripts/smoke.cjs)
  - [x] Completar los [atajos de VLC del proyecto](docs/vlc/panels.md). Se verificaron captura (Shift+S), abrir red (Ctrl+N), información y códecs (Ctrl+I, Ctrl+J).
- [x] Mejorar las animaciones globales en general e interaccion con clics del usuario
- [x] asegurarse que el dynamic lightning tomen TODA la app al reproducir contenido aplicando los colores en funcion del contenido a todo el sistema.
- [x] Performance profiling (RAM/CPU optimization on CachyOS) and final push to `V1`.
- [x] La app debe ya funcionar al 100%, poder estar ya instalada como una app para no desplegarla con comando "npm start", debe aparecer 100% funcional en el panel de aplicaciones de cachyOS. Entonces es necesario desde git el poder instalarla con un comando facil en otro PC con cachyOS.
- [x] Test de audio y video. [Pruebas, mediciones y límites](docs/phase4-vision.md)

### Phase 5: Engine for subtitles and audio channel

- [x] Usar MCP de REA para localizar como VLC puede sincronizar subtitulos y pistas de audio en otros idiomas al elegirlos [Pruebas y límites](docs/phase5-tracks.md)
- [x] Hay peliculas o series que al descargarse traen en su data las pistas de subtitulos y pistas para audio, por lo que es necesario comprobar como funciona. en la ruta /home/raven/Vídeos/pruebas/ dejare un episodio de una serie el cual tiene multiples pistas de audio y subtitulos para que entiendas como funciona. (omitir los subtitulos del opening que inicia del minuto 0 hasta el 1:30, esos subtitulos estan incrustados ya en el video). [Pruebas y límites](docs/phase5-tracks.md)
- [x] cuando comprendas el funcionamiento, aplicarlo a la app y verificar que funcione bien con el episodio haciendo pruebas variadas para comprobar que al cambiar las pistas de audio funcionen y los subtitulos tambien se apliquen. [Pruebas y límites](docs/phase5-tracks.md)
- [x] comprobar que el motor de pistas y subtitulos no rompan componentes de la app ni apartados visuales
- [x] Mejorar animaciones en general para dar la experiencia mas pulida, mejoraria los iconos de interaccion de la superior derecha, les daria una mini animacion al pasar el cursor
- [x] mejoraria el slider de reproduccion principal (el que avanza cuando se reproduce algo) y esas secciones, podriamos adaptarlos para que vayan en base al tema elegido y que se noten mejor el dynamic lightning.
- [x] Mostrar avisos de audio y CC tras confirmar el cambio de pista. [Pruebas de integración](docs/phase5-tracks.md#integración-en-electron)

### Phase 6: The Future *(Optional — depends on completion of all previous development phases)*
- [ ] Make the app available for image visualization.
- [ ] Implement adaptive background color depending on the displayed image.
- [ ] Add image editing tools (crop/cut, export, drawing, blur, text, and more).

