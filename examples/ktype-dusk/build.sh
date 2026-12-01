#!/bin/bash
# Build the "dusk" K-Type firmware. Builds only - this never flashes anything.
#
# Expects this layout (override WORK if yours differs):
#   $WORK/controller   git clone of https://github.com/kiibohd/controller
#   $WORK/kll          git clone of https://github.com/kiibohd/kll
#   $WORK/kll-venv     python venv with: flit layouts gitpython packaging pytest pytest-xdist
#   $WORK/arm-gcc      Arm GNU Toolchain 10.3-2021.10 (see the README)
set -u
WORK="${WORK:-$HOME/Developer}"
HERE="$(cd "$(dirname "$0")" && pwd)"
export CONTROLLER_DIR="$WORK/controller"
export PYTHONPATH="$WORK/kll" CMAKE_POLICY_VERSION_MINIMUM=3.5 PIPENV_ACTIVE=1
export PATH="$WORK/arm-gcc/bin:$WORK/kll-venv/bin:/opt/homebrew/bin:/opt/homebrew/opt/gnu-sed/libexec/gnubin:$PATH"

BUILD="$CONTROLLER_DIR/Build"
OUT="$BUILD/darwin25.K-Type-Dusk.gcc.ninja"   # name carries the macOS kernel major version; adjust if yours differs
mkdir -p "$BUILD" && cd "$BUILD" || exit 1
rm -rf K-Type-Dusk "$OUT"
mkdir -p "$OUT"

# dusk_base.kll = the stock K-Type default map with the autostarting miami_wave turned off
python3 - "$WORK/kll/kll/layouts/k-type/update.1.kll" "$OUT/dusk_base.kll" <<'PY'
import sys
src = open(sys.argv[1]).read()
old = "A[miami_wave] <= framedelay:3, framestretch, loop, replace:clear, pfunc:interp, start;"
assert old in src, "stock update.1.kll changed; adjust this script"
open(sys.argv[2], "w").write(src.replace(old, old.replace(", start;", ";")))
PY
# KLL looks for layout files in the cmake build dir first and SILENTLY skips any it cannot find
cp "$HERE/dusk.kll" "$OUT/"

"$HERE/ktype-dusk.bash" > "$HERE/build.log" 2>&1
rc=$?
for f in dusk_base.kll dusk.kll; do
  grep -q "$OUT/$f" "$HERE/build.log" || { echo "ABORT: KLL did not pick up $f (see build.log)"; exit 2; }
done
[ $rc -eq 0 ] && echo "Built: $OUT/kiibohd.dfu.bin" || echo "Build failed, see $HERE/build.log"
exit $rc
