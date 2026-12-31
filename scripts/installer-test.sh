#!/usr/bin/env bash
# Exercise the curl pipeline and prompts without modifying system packages.
set -euo pipefail
cd "$(dirname "$0")/.."
root=$(mktemp -d)
trap 'rm -rf -- "$root"' EXIT
export XDG_DATA_HOME="$root/data" XDG_BIN_HOME="$root/bin" TERM=xterm-256color
unset V_AMPERE_TEXTURE V_AMPERE_DATA_HOME NO_COLOR V_AMPERE_MOTION
mkdir "$root/mock"
cp install.sh "$root/"
cd "$root"
export PATH="$root/mock:$PATH"
cat > "$root/mock/pacman" <<'MOCK'
#!/bin/bash
printf 'nodejs>=22.12\nmpv\n'
exit 127
MOCK
cat > "$root/mock/sudo" <<'MOCK'
#!/bin/bash
[[ -t 0 && $* == 'pacman -S --needed nodejs mpv' ]]
MOCK
export TEST_HEAD=0123456789abcdef0123456789abcdef01234567
cat > "$root/mock/git" <<'MOCK'
#!/bin/bash
[[ $1 == ls-remote && ${!#} == refs/heads/V1 ]] || exit 1
printf '%s\trefs/heads/V1\n' "$TEST_HEAD"
MOCK
cat > "$root/mock/curl" <<'MOCK'
#!/bin/bash
[[ -z ${BROKEN:-} ]] || exit 1
[[ ${!#} == "https://codeload.github.com/RavenCore99/V-Ampere/tar.gz/$TEST_HEAD" ]] || exit 2
tar czf - --files-from /dev/null
MOCK
cat > "$root/mock/npm" <<'MOCK'
#!/bin/bash
set -eu
[[ $PWD == "$XDG_DATA_HOME"/v-ampere/releases/*/source ]] || exit 1
if [[ $1 == ci ]]; then
  mkdir -p node_modules/electron
  touch node_modules/electron/install.js
  sleep .25
else
  mkdir -p dist assets/brand node_modules/{.v-ampere,electron/dist}
  echo html >dist/index.html
  echo image >assets/brand/logo.png
  ln -s /usr/bin/true node_modules/.v-ampere/player
  mkdir -p scripts
  for file in scripts/{check-performance.sh,benchmark.cjs,metrics.cjs,texture-report.cjs}; do echo mock >"$file"; done
  if [[ ${V_AMPERE_TEXTURE:-0} == 1 && -z ${BAD_GPU:-} ]]; then
    ln -s /usr/bin/true node_modules/.v-ampere/player-gl
    echo addon >node_modules/.v-ampere/descriptor.node
  fi
  cat >node_modules/electron/dist/electron <<'APP'
#!/bin/bash
if [[ ${ELECTRON_RUN_AS_NODE:-0} != 1 ]]; then
  [[ ${V_AMPERE_TEXTURE:-0} == "${EXPECTED_TEXTURE:-0}" ]]
fi
APP
  chmod +x node_modules/electron/dist/electron
fi
MOCK
chmod +x "$root"/mock/*
script -qec 'cat install.sh | bash' /dev/null >"$root/tty"
grep -q '⠋' "$root/tty"
grep -q '38;5;231m━' "$root/tty"
grep -q '100%' "$root/tty"
grep -qF '[?25h' "$root/tty"
desktop-file-validate "$XDG_DATA_HOME/applications/v-ampere.desktop"
"$XDG_BIN_HOME/v-ampere"
base=$XDG_DATA_HOME/v-ampere
current=$(readlink "$base/current")
test -s "$current/scripts/check-performance.sh"
grep -qx "$TEST_HEAD" "$current/../revision"
grep -q "$TEST_HEAD" "$root/tty"
if BROKEN=1 NO_COLOR=1 script -qec 'cat install.sh | bash' /dev/null >"$root/failure"; then exit 1; fi
grep -q '×  Download V1' "$root/failure"
! grep -q '⠋' "$root/failure"
[[ $(readlink "$base/current") == "$current" && $(ls -1 "$base/releases" | wc -l) == 1 ]]
grep -qF '__  __ ____' "$root/tty"
if BAD_GPU=1 V_AMPERE_TEXTURE=1 script -qec 'cat install.sh | bash' /dev/null >"$root/bad-gpu"; then exit 1; fi
grep -q '×  Verify runtime' "$root/bad-gpu"
[[ $(readlink "$base/current") == "$current" ]]
NO_COLOR=1 script -qec 'cat install.sh | V_AMPERE_TEXTURE=1 bash' /dev/null >"$root/update"
grep -q 'Update current installation' "$root/update"
[[ $(readlink "$base/current") != "$current" && $(readlink "$base/previous") == "$current" ]]
EXPECTED_TEXTURE=1 "$XDG_BIN_HOME/v-ampere"
V_AMPERE_TEXTURE=0 "$XDG_BIN_HOME/v-ampere"
experimental=$(readlink "$base/current")
NO_COLOR=1 script -qec 'cat install.sh | bash' /dev/null >"$root/standard"
test ! -f "$base/current/.texture-enabled"
test -s "$base/current/scripts/check-performance.sh"
"$XDG_BIN_HOME/v-ampere"
ln -s "$(readlink -f "$base/previous")" "$base/rollback.$$"
mv -Tf "$base/rollback.$$" "$base/current"
[[ $(readlink "$base/current") == "$experimental" ]]
EXPECTED_TEXTURE=1 "$XDG_BIN_HOME/v-ampere"
echo 'PASS package selection, interactive prompts, animation, desktop entry, update, failure recovery and rollback'
