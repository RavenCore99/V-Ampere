#!/usr/bin/env bash
# Runs from the active release with a temporary library and profile.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
case "${1:-quick}" in
  quick) export AMP_WARMUP=3 AMP_SECONDS=8 AMP_REPEATS=3 ;;
  full) export AMP_WARMUP=30 AMP_SECONDS=120 AMP_REPEATS=3 ;;
  *) echo 'Usage: bash scripts/check-performance.sh [quick|full] [texture]' >&2; exit 2 ;;
esac
export AMP_COMPARE=rgba
if [[ ${2:-} == texture ]]; then
  export AMP_COMPARE=1
elif [[ -n ${2:-} ]]; then
  echo 'Usage: bash scripts/check-performance.sh [quick|full] [texture]' >&2
  exit 2
fi
if [[ $AMP_COMPARE == 1 && ( ! -x node_modules/.v-ampere/player-gl || ! -s node_modules/.v-ampere/descriptor.node ) ]]; then
  echo 'Instala la versión de prueba con V_AMPERE_TEXTURE=1.' >&2
  exit 1
fi
reports=${XDG_STATE_HOME:-$HOME/.local/state}/v-ampere
mkdir -p "$reports"
report=$(mktemp -d "$reports/performance.XXXXXXXX")
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
export TMPDIR="$scratch" AMP_WINDOWED=1 AMP_CLIP=1080-60 V_AMPERE_VIDEO=1080
unset AMP_FIXTURE_DIR AMP_FIRST_RUN V_AMPERE_TRACE ELECTRON_RUN_AS_NODE
export AMP_REPORT_DIR="$report"
if [[ -f ../revision ]]; then cp ../revision "$report/revision"; fi
# Record only graphics dependencies relevant to EGL initialization.
if command -v pacman >/dev/null; then
  pacman -Q libglvnd mesa libepoxy egl-gbm nvidia-utils nvidia-580xx-utils >"$report/graphics.txt" 2>/dev/null || true
fi
echo "Informe local en $report"
echo 'Mantén la ventana visible y sin cambiar de tamaño hasta que termine la prueba.'
node_modules/electron/dist/electron scripts/benchmark.cjs >"$report/benchmark.log" 2>&1 || {
  {
    echo 'Prueba incompleta. No se calcula el ahorro de CPU. Consulta benchmark.log.'
    grep -E '^(DMA-BUF|Texture device|Texture transport|Retry with|Error:)' "$report/benchmark.log" | tail -12 || true
  } | tee "$report/summary.txt" >&2
  exit 1
}
node scripts/texture-report.cjs "$report/results.jsonl" 2>&1 | tee "$report/summary.txt"
