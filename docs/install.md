# Install V-Ampere on CachyOS

Open a terminal as your regular user on the target PC. Run this line.

```bash
curl -fsSL --proto '=https' --connect-timeout 15 --retry 3 "https://raw.githubusercontent.com/RavenCore99/V-Ampere/V1/install.sh?v=$(date +%s)" | bash
```

Approve missing packages if pacman asks. Only this step uses sudo.

Wait for **100%** and open **V-Ampere** from Applications.

Run the same command to update. The installer resolves the tip of `V1` with Git, downloads that exact archive and prints its commit ID when the update succeeds. It keeps that ID in `~/.local/share/v-ampere/current/../revision`. If the download or build fails, the launcher keeps the previous release.

The command executes the public V1 installer. Use it only if you trust this repository.

It downloads the source, installs locked npm dependencies and Electron, then builds the player.

No GitHub account, checkout or file transfer is required.

The launcher is `~/.local/bin/v-ampere`. Previous builds stay under `~/.local/share/v-ampere/releases`.

The current release changes only after verification. Default file associations stay unchanged.

For plain output set `V_AMPERE_MOTION=0` or `NO_COLOR=1` on the Bash process.

Developers with a prepared checkout can use `bash install.sh --local`.

### Updates and recovery

Close the app before updating. The same command builds in a fresh directory, verifies the runtime and atomically replaces the active link. Reopen V-Ampere to use it. Preferences and history live outside the release. Hardware detection runs on the target machine. The animated banner, shimmer and Braille indicators require a wide interactive terminal.

After a successful update, the previous installation is available as `previous`. With V-Ampere closed, use the following to switch back on the default installation or a custom data directory.

```bash
base=${V_AMPERE_DATA_HOME:-${XDG_DATA_HOME:-$HOME/.local/share}/v-ampere}
test -x "$base/previous/node_modules/.v-ampere/player" &&
  ln -s "$(readlink -f "$base/previous")" "$base/rollback.$$" &&
  mv -Tf "$base/rollback.$$" "$base/current"
```

See [performance measurements](performance/README.md) for the diagnostic panel and benchmark.

### Test the experimental Linux texture backend

Close V-Ampere first. Use the same desktop account and data directory as the previous install. This variant installs libepoxy if missing, builds and verifies the EGL helper and native module, and enables the trial for this release in the usual launcher.

```bash
curl -fsSL --proto '=https' --connect-timeout 15 --retry 3 "https://raw.githubusercontent.com/RavenCore99/V-Ampere/V1/install.sh?v=$(date +%s)" | V_AMPERE_TEXTURE=1 bash
```

Start V-Ampere from Applications and open a local video in Automático. Check Ajustes → Rendimiento → Diagnóstico de reproducción for **OpenGL · DMA-BUF (experimental)**. The app tries to match the Electron adapter to a local DRM render node. If detection is ambiguous or initialization fails, the stable path remains available. Compatibilidad requests software decoding on the next open.

To temporarily bypass the trial, close V-Ampere and run `V_AMPERE_TEXTURE=0 ~/.local/bin/v-ampere`. To disable the trial for future launches, update with the normal command at the top of this page.

### Compare both routes on the laptop

Close V-Ampere. The standard installation includes a local comparison of the original RGBA pipe and the optimized shared-memory route. Both use the same clip, canvas and decoder. Run it as the same user.

```bash
bash ~/.local/share/v-ampere/current/scripts/check-performance.sh
```

Keep the window visible and at the same size. The quick check runs three pairs of synthetic H.264 1080p60 clips. Add `full` for the sustained protocol with 30 seconds of warm-up and 120 seconds of measurement per route and pair. Allow about 16 minutes and 1 GB of temporary storage for that run. Record AC and battery runs separately. The optional experimental build also accepts `quick texture` or `full texture` to compare the optimized RGBA path against DMA-BUF. The standard test requires no EGL helper.

The command prints the local report folder under `~/.local/state/v-ampere/` or `$XDG_STATE_HOME/v-ampere/`. The summary compares aggregate CPU, drawing cadence, drops and frame intervals. The JSONL also contains per-process memory at startup, after warm-up and at the end. The diagnostic uses its own temporary profile, generates test media and sends no reports. Only compare complete pairs. A missing candidate ends the test without counting recovery as a valid comparison.
