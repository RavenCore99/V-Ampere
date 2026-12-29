#!/usr/bin/env bash
set -euo pipefail

# Install into a new versioned directory, switching the launcher only after a successful build.
repo=https://github.com/RavenCore99/V-Ampere.git
base=${V_AMPERE_DATA_HOME:-${XDG_DATA_HOME:-$HOME/.local/share}/v-ampere}
bin=${XDG_BIN_HOME:-$HOME/.local/bin}
apps=${XDG_DATA_HOME:-$HOME/.local/share}/applications
case ${1:-} in
  --local) prerequisites=(node npm g++ pkg-config mpv ffmpeg ffprobe) ;;
  --revision)
    [[ ${2:-} =~ ^[0-9a-f]{40}$ ]] || { echo 'Expected a full V1 commit hash.' >&2; exit 2; }
    prerequisites=(gh git node npm g++ pkg-config mpv ffmpeg ffprobe) ;;
  '') prerequisites=(gh git node npm g++ pkg-config mpv ffmpeg ffprobe) ;;
  *) echo "Usage: bash install.sh [--local | --revision SHA]" >&2; exit 2 ;;
esac
for command in "${prerequisites[@]}"; do
  command -v "$command" >/dev/null || { echo "Missing prerequisite: $command" >&2; exit 1; }
done
node -e 'const [a,b]=process.versions.node.split(".").map(Number); if(a<22 || (a===22 && b<12)) process.exit(1)' || { echo 'Node.js 22.12 or newer is required.' >&2; exit 1; }
pkg-config --exists mpv || { echo 'libmpv development headers and pkg-config metadata are required (CachyOS: mpv).' >&2; exit 1; }
mkdir -p "$base/releases" "$bin" "$apps"
release=$(mktemp -d "$base/releases/release.XXXXXXXX")
complete=0
cleanup() { if [[ $complete == 0 ]]; then rm -rf -- "$release"; fi; }
trap cleanup EXIT
if [[ ${1:-} == --local ]]; then
  cd "$(dirname "${BASH_SOURCE[0]}")"
  npm run build
  # Copy a self-contained runtime even when node_modules is a symlink on a game drive.
  mkdir -p "$release/source"/{assets/brand,node_modules/electron}
  cp -a dist electron package.json "$release/source/"
  cp assets/brand/logo.png "$release/source/assets/brand/"
  cp -a node_modules/{chokidar,readdirp,.v-ampere} "$release/source/node_modules/"
  cp -a node_modules/electron/dist "$release/source/node_modules/electron/"
  cd "$release/source"
else
  git -c credential.https://github.com.helper= -c 'credential.https://github.com.helper=!gh auth git-credential' clone --quiet --depth 1 --branch V1 "$repo" "$release/source"
  cd "$release/source"
  revision=$(git rev-parse HEAD)
  if [[ ${1:-} == --revision && $revision != "${2:-}" ]]; then
    echo 'V1 changed while downloading. Run the install command again.' >&2
    exit 1
  fi
  echo "Building V-Ampere V1 at $revision"
  npm ci --include=dev
  node node_modules/electron/install.js
  npm run build
fi
[[ -x node_modules/electron/dist/electron && -x node_modules/.v-ampere/player && -f dist/index.html && -f assets/brand/logo.png ]] || { echo 'Build is incomplete.' >&2; exit 1; }
node -e 'require("chokidar")'
# The symlink replacement is atomic on the same filesystem.
ln -s "$release/source" "$base/current.new.$$"
mv -Tf "$base/current.new.$$" "$base/current"
complete=1
cat > "$bin/v-ampere" <<LAUNCHER
#!/usr/bin/env bash
source_dir=$(printf '%q' "$base/current")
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
MimeType=audio/flac;audio/mpeg;audio/ogg;audio/x-wav;video/mp4;video/webm;video/x-matroska;
Categories=AudioVideo;Player;
DESKTOP
command -v update-desktop-database >/dev/null && update-desktop-database "$apps" || true
echo "Installed V-Ampere. Launch from your application menu or $bin/v-ampere"
echo "Previous releases remain in $base/releases for rollback."
