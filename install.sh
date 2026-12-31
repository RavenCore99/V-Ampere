#!/usr/bin/env bash
set -euo pipefail

# Keep prompts on the terminal even when the script arrives through curl.
mode=${1:-remote}
ref=V1
base=${V_AMPERE_DATA_HOME:-${XDG_DATA_HOME:-$HOME/.local/share}/v-ampere}
bin=${XDG_BIN_HOME:-$HOME/.local/bin}
apps=${XDG_DATA_HOME:-$HOME/.local/share}/applications
release='' complete=0 step=0 total=5 animated=0
mint='' violet='' reset=''
fail() { printf '  ×  %s\n' "$*" >&2; exit 1; }
cleanup() {
  if (( animated )); then printf '\r\033[K\033[?25h%s' "$reset"; fi
  if [[ -n $release && $complete == 0 ]]; then
    rm -rf -- "$release"
    rm -f -- "$base/current.new.$$" "$base/previous.new.$$"
  fi
}

# Only completed stages fill the bar. The light moving across it is activity.
frame() {
  local tick=$1 label=$2 i bar='' ink pulse='⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'
  if [[ $label == "Verify runtime" ]]; then pulse=⢀⡀⠄⠂⠁⠈⠐⠠⢀⣀; fi
  local symbol=${pulse:tick%10:1}
  if (( step == total )); then symbol=▶; fi
  local colors=(81 80 79 78 117 111 105 141 177 207)
  for ((i=0;i<20;i++)); do
    ink=239
    if (( i < step*20/total )); then ink=${colors[(i+tick/3)%10]}; fi
    case $(( (tick+24-i)%24 )) in
      0) ink=231 ;; 1) ink=159 ;; 2) ink=111 ;;
    esac
    printf -v bar '%s\033[38;5;%sm━' "$bar" "$ink"
  done
  local highlight=$(( 245 + (tick%16<=8 ? tick%16 : 16-tick%16) ))
  printf '\r\033[K  %s%s  %s%s %3d%%  \033[38;5;%sm%s%s' "$mint" "$symbol" "$bar" "$reset" "$((step*100/total))" "$highlight" "$label" "$reset"
}
stage() {
  local label=$1 tick=0 pid
  shift
  if (( !animated )); then printf '  [%d/%d] %s\n' "$((step+1))" "$total" "$label"; fi
  "$@" >"$release/build.log" 2>&1 &
  pid=$!
  if (( animated )); then
    while kill -0 "$pid" 2>/dev/null; do frame "$tick" "$label"; tick=$((tick+1)); sleep .085; done
    printf '\r\033[K'
  fi
  if ! wait "$pid"; then
    tail -30 "$release/build.log" >&2
    fail "$label"
  fi
  step=$((step+1))
  if (( animated )); then printf '  %s✓%s  %s\n' "$mint" "$reset" "$label"; fi
}

banner() {
  if (( animated )); then
    local row n=0
    local colors=(81 80 117 141 177 207)
    while IFS= read -r row; do
      printf '  \033[38;5;%sm%s%s\n' "${colors[n++]}" "$row" "$reset"
    done <<'LOGO'
 __     __       _    __  __ ____  _____ ____  _____
 \ \   / /      / \  |  \/  |  _ \| ____|  _ \| ____|
  \ \ / /_____ / _ \ | |\/| | |_) |  _| | |_) |  _|
   \ V /_____/ ___ \| |  | |  __/| |___|  _ <| |___
    \_/     /_/   \_\_|  |_|_|   |_____|_| \_\_____|
LOGO
  fi
  printf '\n  %s▂▅▇▃%s▆▂  V-AMPERE%s   /   CachyOS\n\n' "$mint" "$violet" "$reset"
}

dependencies() {
  local packages=(gcc pkgconf mpv ffmpeg xdg-user-dirs desktop-file-utils gtk3 nss alsa-lib libxss mesa libcups)
  packages+=('nodejs>=22.12' npm)
  if [[ ${V_AMPERE_TEXTURE:-0} == 1 ]]; then packages+=(libepoxy); fi
  if [[ $mode != --local ]]; then packages+=(curl tar gzip); fi
  if [[ $mode == remote ]]; then packages+=(git); fi
  local missing status=0
  missing=$(pacman -T "${packages[@]}") || status=$?
  if (( status == 127 )) && [[ -n $missing ]]; then
    local targets=()
    while IFS= read -r package; do targets+=("${package%%>*}"); done <<< "$missing"
    printf '  +  %s\n' "${targets[*]}"
    sudo pacman -S --needed "${targets[@]}" </dev/tty
  elif (( status != 0 )); then fail 'Could not check CachyOS packages.'; fi
  node -e 'const [a,b]=process.versions.node.split(".").map(Number); if(a<22 || (a===22 && b<12)) process.exit(1)' || fail 'Use Node.js 22.12 or newer.'
  pkg-config --exists mpv || fail 'Missing libmpv headers.'
}

fetch() {
  # Resolve V1 once, then download an immutable archive even during a concurrent push.
  local head
  if [[ $mode == remote ]]; then
    head=$(GIT_TERMINAL_PROMPT=0 git ls-remote --exit-code https://github.com/RavenCore99/V-Ampere.git refs/heads/V1)
    ref=${head%%$'\t'*}
    [[ $ref =~ ^[0-9a-f]{40}$ ]] || fail 'Cannot resolve V1.'
  fi
  printf '%s\n' "$ref" > "$release/revision"
  curl -fLsS --retry 2 "https://codeload.github.com/RavenCore99/V-Ampere/tar.gz/$ref" |
    tar -xz --strip-components=1 -C "$release/source"
}
copy_runtime() {
  local dest=$release/source
  mkdir -p "$dest"/{assets/brand,node_modules/electron}
  cp -a dist electron package.json "$dest/"
  if [[ ${V_AMPERE_TEXTURE:-0} == 1 ]]; then
    mkdir -p "$dest/scripts"
    cp scripts/{check-performance.sh,benchmark.cjs,metrics.cjs,texture-report.cjs} "$dest/scripts/"
  fi
  cp assets/brand/logo.png "$dest/assets/brand/"
  cp -a node_modules/{chokidar,readdirp,.v-ampere} "$dest/node_modules/"
  cp -a node_modules/electron/dist "$dest/node_modules/electron/"
}
verify() {
  test -x node_modules/electron/dist/electron
  test -x node_modules/.v-ampere/player
  test -s dist/index.html
  test -s assets/brand/logo.png
  ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/electron -e 'require("chokidar")'
  if [[ ${V_AMPERE_TEXTURE:-0} == 1 ]]; then
    test -x node_modules/.v-ampere/player-gl
    test -s node_modules/.v-ampere/descriptor.node
    ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/electron -e 'require("./node_modules/.v-ampere/descriptor.node")'
    for file in scripts/{check-performance.sh,benchmark.cjs,metrics.cjs,texture-report.cjs}; do
      test -s "$file"
    done
    touch .texture-enabled
  fi
}
install_app() {
  case $mode in
    --revision) [[ ${2:-} =~ ^[0-9a-f]{40}$ ]] || fail 'Expected a full V1 commit hash.'; ref=$2 ;;
    --local) total=4 ;;
    remote) ;;
    *) fail 'Usage: bash install.sh [--local | --revision SHA]' ;;
  esac
  (( EUID != 0 )) || fail 'Run as your desktop user, without sudo.'
  command -v pacman >/dev/null || fail 'CachyOS with pacman is required.'
  trap cleanup EXIT
  trap 'exit 130' INT TERM HUP
  if [[ -t 1 && ${TERM:-dumb} != dumb && -z ${NO_COLOR:-} && ${V_AMPERE_MOTION:-1} != 0 ]] && (( $(tput cols 2>/dev/null || echo 0) >= 65 )); then
    animated=1
    mint=$'\033[38;5;80m' violet=$'\033[38;5;141m' reset=$'\033[0m'
  fi
  banner
  if [[ -L $base/current ]]; then printf '  ↻  Update current installation\n'; fi
  dependencies
  mkdir -p "$base/releases" "$bin" "$apps"
  release=$(mktemp -d "$base/releases/release.XXXXXXXX")
  mkdir "$release/source"
  if (( animated )); then printf '\033[?25l'; fi
  case $mode in
    --local)
      cd "$(dirname "${BASH_SOURCE[0]}")"
      stage 'Build player' npm run build
      stage 'Copy runtime' copy_runtime
      cd "$release/source" ;;
    *)
      stage 'Download V1' fetch
      cd "$release/source"
      stage 'Install modules' npm ci --include=dev --no-audit --no-fund
      stage 'Prepare Electron' node node_modules/electron/install.js
      stage 'Build player' npm run build ;;
  esac
  stage 'Verify runtime' verify
  register
  if (( animated )); then
    frame 23 'V-Ampere  ·  Ready'
    printf '\033[?25h\n'
    animated=0
  else
    printf '  ▶  100%%  V-Ampere  ·  Ready\n'
  fi
  if [[ -s $release/revision ]]; then printf '  V1  %s\n' "$(cat "$release/revision")"; fi
  if [[ -f $release/source/.texture-enabled ]]; then printf '  EGL / DMA-BUF  ·  Experimental mode enabled\n'; fi
  printf '  Open from Applications or %s/v-ampere\n\n' "$bin"
}

register() {
cat > "$bin/v-ampere" <<LAUNCHER
#!/usr/bin/env bash
source_dir=$(printf '%q' "$base/current")
if [[ -f "\$source_dir/.texture-enabled" ]]; then
  export V_AMPERE_TEXTURE=\${V_AMPERE_TEXTURE:-1}
fi
exec "\$source_dir/node_modules/electron/dist/electron" "\$source_dir" "\$@"
LAUNCHER
chmod +x "$bin/v-ampere"
# Desktop entry values require escaping backslashes, spaces and quotes in Exec.
desktop_exec=${bin//\\/\\\\}; desktop_exec=${desktop_exec//\"/\\\"}; desktop_exec=${desktop_exec//\$/\\\$}; desktop_exec=${desktop_exec//\`/\\\`}
icon=${base//\\/\\\\}
cat > "$apps/v-ampere.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=V-Ampere
Exec="$desktop_exec/v-ampere" %F
Icon=$icon/current/assets/brand/logo.png
Terminal=false
StartupWMClass=v-ampere
MimeType=audio/flac;audio/mpeg;audio/ogg;audio/x-wav;video/mp4;video/webm;video/x-matroska;image/png;image/jpeg;image/webp;image/avif;image/gif;image/bmp;
Categories=AudioVideo;Player;
DESKTOP
command -v update-desktop-database >/dev/null && update-desktop-database "$apps" || true
# The symlink replacement is atomic on the same filesystem.
if [[ -L $base/current && -d $base/current ]]; then
  ln -s "$(readlink -f "$base/current")" "$base/previous.new.$$"
  mv -Tf "$base/previous.new.$$" "$base/previous"
fi
ln -s "$release/source" "$base/current.new.$$"
mv -Tf "$base/current.new.$$" "$base/current"
complete=1
}

# Run only after Bash has parsed the entire installer.
install_app "$@"
exit 0
