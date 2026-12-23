#!/usr/bin/env bash
# Builds the web app and publishes it to the gh-pages branch of this game's own repository, which GitHub Pages
# then serves. The branch holds only the built files and is replaced on every publish.
#
# It refuses to run unless "origin" is a repository named minifolk-windfall: while the game lives in a folder of
# another repository, publishing would replace that repository's own pages.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
ORIGIN="$(git -C "$ROOT" remote get-url origin)"
case "$(echo "$ORIGIN" | tr '[:upper:]' '[:lower:]')" in
  *minifolk-windfall|*minifolk-windfall.git) ;;
  *) echo "publish.sh: origin is $ORIGIN, not a minifolk-windfall repository. Nothing published."; exit 1 ;;
esac
PY="${PYTHON:-}"
if [ -z "$PY" ]; then
  for c in python3 python; do
    if "$c" -c "import sys" >/dev/null 2>&1; then PY="$c"; break; fi
  done
fi
"$PY" "$HERE/build.py"

cd "$HERE/build"
rm -rf .git
git init -q -b gh-pages
git add -A
git -c user.name="$(git -C "$ROOT" config user.name)" -c user.email="$(git -C "$ROOT" config user.email)" \
  commit -q -m "Publish web app from $(git -C "$ROOT" rev-parse --short HEAD)"
git push -q -f "$ORIGIN" gh-pages
rm -rf .git
echo "published to gh-pages"
