# V-Ampere

Phase 1 delivers a desktop design gallery for a CachyOS media player. Browse the studies with the thumbnail tabs or previous and next controls. With a tab focused, use ←, →, Home or End. Switch between fit and original size to inspect details.

[View the offline gallery](mockups/stitch/index.html) by opening the HTML file locally. All previews are bundled PNGs. The controls inside the pictures illustrate future playback and editing features.

![V-Ampere library study](mockups/stitch/library.png)

## Run on Linux

Use Node.js 22.12 or newer, npm and a graphical session. The first installation needs network access for the locked dependencies and Electron runtime.

```sh
npm ci
npm test
npm start
```

On mounts that strip executable permissions, including the development checkout on CachyOS, replace `npm ci` with `bash scripts/setup-linux.sh`. It installs to a fresh directory under the user cache and links the local `node_modules` there. Keep that directory while using this checkout.

- `npm run dev` starts the loopback Vite server and Electron together.
- `npm run dev:web` starts only the Vite preview for development.
- `npm test` checks the lighting reference, runs TypeScript and Vite, then opens a short-lived Electron smoke test. It verifies image decoding, tab selection, keyboard wraparound and zoom.
- `npm run build` produces the renderer in `dist/`. Run `npm start` to open it in Electron.

## Architecture

The [Electron main process](electron/main.cjs) owns the window. It loads the bundled renderer in normal use, rejects new windows and prevents page navigation. The renderer runs sandboxed with context isolation and no Node integration. Only PNG previews enter the application from the Stitch directory. The original design exports remain separate.

[React](src/main.tsx) renders the studies registered in the [catalog](src/studies.ts). [Zustand](src/gallery-store.ts) holds selection and zoom. Tailwind and CSS define the layout, and Framer Motion handles transitions. The [brand assets](assets/brand/) follow the [visual direction](assets/referencias_visuales/estetica.md).

The next phase will add a narrow IPC interface for media commands and events. Native playback, file scanning and FFmpeg jobs belong outside the renderer. The gallery does not currently open user media or execute native media tools.

## Research and decisions

- [Project blueprint and milestones](AGENT.md)
- [REA evidence, VLC controls and 17 panel captures](docs/vlc/README.md)
- [Brave lighting measurements and rendering model](docs/lighting/README.md)
- [Stitch exports and local studies](mockups/stitch/README.md)
