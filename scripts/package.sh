#!/bin/bash
# Makes jarvis-mac-arm64.tar.gz, the ready-to-run Jarvis that install.sh downloads: the code, its packages and the built Mac helpers.
# Works on a copy in a temp folder, so nothing is built or installed here. The same files and the same Xcode give the same archive.
#   scripts/package.sh [output folder] [--stamp v1.0.0]
# The output folder is dist/ unless you name one. --stamp also writes the version into package.json, and the version and the archive's sha256 into install.sh.
# Jarvis reads his version from package.json and compares it with install.sh on GitHub to update himself, so publish the archive before you push install.sh.
set -euo pipefail
export LC_ALL=C TZ=UTC COPYFILE_DISABLE=1
REPO="$(cd "$(dirname "$0")/.." && pwd)"; NAME=jarvis-mac-arm64.tar.gz; OUT=""; VERSION=""
say() { printf '\n\033[1m%s\033[0m\n' "$1"; }
stop() { printf '\n\033[31m%s\033[0m\n' "$1" >&2; exit 1; }
while [ $# -gt 0 ]; do case "$1" in
  --stamp) VERSION="${2:-}"; [[ "$VERSION" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || stop "--stamp needs a version like v1.0.0."; shift 2;;
  -*) stop "I don't know the option $1.";;
  *) [ -z "$OUT" ] || stop "Name one output folder only."; OUT="$1"; shift;;
esac; done
OUT="${OUT:-$REPO/dist}"
[ "$(uname)" = Darwin ] || stop "The archive can only be made on a Mac."
for c in git npm swiftc codesign vtool; do command -v $c >/dev/null || stop "$c is needed to make the archive."; done
if [ -n "$VERSION" ]; then for k in VERSION JARVIS_SHA; do [ "$(grep -c "^$k=" "$REPO/install.sh" 2>/dev/null)" = 1 ] || stop "install.sh needs exactly one line that starts with $k=."; done; fi

if [ -n "$VERSION" ]; then # before the copy, so the archive knows its own version
  for f in package.json package-lock.json; do sed -E "1,/\"version\"/s/\"version\": \"[^\"]*\"/\"version\": \"${VERSION#v}\"/" "$REPO/$f" > "${TMPDIR:-/tmp}/jarvis-stamp.$$" && cat "${TMPDIR:-/tmp}/jarvis-stamp.$$" > "$REPO/$f"; rm -f "${TMPDIR:-/tmp}/jarvis-stamp.$$"; done
fi
say "1/5  Copying the code"
DIRTY="$(git -C "$REPO" status --porcelain --untracked-files=all -- .)"
[ -z "$DIRTY" ] || printf 'Heads up: these changes are not committed, and they go into the archive:\n%s\n' "$DIRTY"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/jarvis-package.XXXXXX")"; WORK="$(cd "$WORK" && pwd -P)"; trap 'rm -rf "$WORK"' EXIT
J="$WORK/jarvis"; mkdir "$J"
# Tracked files and new ones, minus what git ignores. install.sh stays out because it holds this archive's sha.
git -C "$REPO" ls-files -z --cached --others --exclude-standard | while IFS= read -r -d '' f; do
  case "$f" in install.sh|scripts/package.sh|.gitignore|.github/*|*.test.mjs|*.check.mjs|data/*) continue;; esac
  [ -f "$REPO/$f" ] || continue
  mkdir -p "$J/$(dirname "$f")"; cp "$REPO/$f" "$J/$f"
done
[ -f "$J/server.mjs" ] || stop "The code did not copy."

say "2/5  Building the Mac helpers"
build() { sh "$J/$1" >"$WORK/log" 2>&1 || { cat "$WORK/log" >&2; stop "$1 failed."; }; echo "  $1"; }
for b in mac/build.sh mac/mouth/build.sh mac/ears/build.sh mac/tab/build.sh mac/photos/build.sh; do build "$b"; done
mkdir "$WORK/tmp"; APP="$(TMPDIR="$WORK/tmp" sh "$J/mac/app/install.sh" --build-only 2>"$WORK/log" | tail -1)" || { cat "$WORK/log" >&2; stop "mac/app/install.sh failed."; }
mv "$APP" "$J/mac/app/Jarvis.app"; echo "  mac/app/install.sh --build-only"
APPS=("mac/Jarvis.app" "mac/ears/Jarvis Ears.app" "mac/tab/Jarvis Tab.app" "mac/photos/Jarvis Photos.app" "mac/app/Jarvis.app")
TOOLS=(mac/jarvis-chat mac/mouth/mouth mac/photos/jarvis-alike)

say "3/5  Installing packages"
(cd "$J" && npm ci --omit=dev --ignore-scripts --os=darwin --cpu=arm64 --no-audit --no-fund --loglevel=error)
N="$J/node_modules"
# Only what Node on an Apple silicon Mac loads. Licence files always stay with the package they belong to.
rm -rf "$N/.bin" "$N/@types" "$N/onnxruntime-web"
clear() { find "$1" -type f ! -iname 'licen[sc]e*' ! -iname '*-licen[sc]e*' ! -iname 'notice*' ! -iname 'copying*' -delete; }
clear "$N/@anthropic-ai/sdk/src"; clear "$N/@huggingface/transformers/src"
find "$N/onnxruntime-node/bin" -mindepth 2 -maxdepth 2 -type d ! -name darwin -prune -exec rm -rf {} +
L=("$N"/onnxruntime-node/bin/*/darwin/arm64/libonnxruntime.*.*.*.dylib); S="$(dirname "${L[0]}")/libonnxruntime.1.dylib"
if [ -f "${L[0]}" ] && cmp -s "${L[0]}" "$S"; then rm "${L[0]}"; fi # the same library twice; the binding opens the short name
find "$N/@huggingface/transformers/dist" -type f ! -name 'transformers.node.mjs' ! -name 'transformers.node.cjs' -delete
rm -f "$N/kokoro-js/dist/kokoro.web.js"
for v in "$N"/kokoro-js/voices/*.bin; do grep -q "'$(basename "$v" .bin)'" "$J"/*.mjs || rm "$v"; done # only the voices Jarvis uses
find "$N" -type d \( -name test -o -name tests -o -name __tests__ -o -name example -o -name examples -o -name benchmark -o -name benchmarks -o -name docs \) -prune | while IFS= read -r d; do
  if [ -f "$(dirname "$d")/package.json" ]; then clear "$d"; fi
done
find "$N" -type f \( -name '*.map' -o -name '*.d.ts' -o -name '*.d.mts' -o -name '*.d.cts' -o -name '*.tsbuildinfo' \) -delete
find "$N" -type d -empty -delete

say "4/5  Checking"
for a in "${APPS[@]}"; do
  codesign --verify --deep --strict "$J/$a" || stop "$a is not signed properly."
  [ "$(plutil -extract LSMinimumSystemVersion raw "$J/$a/Contents/Info.plist")" = 26.0 ] || stop "$a should ask for macOS 26.0."
done
for t in "${TOOLS[@]}"; do codesign --verify --strict "$J/$t" || stop "$t is not signed properly."; done
find "$J/mac" -type f -perm +111 ! -name '*.sh' -print0 | while IFS= read -r -d '' f; do
  [ "$(vtool -show-build "$f" | awk '/minos/ { print $2 }')" = 26.0 ] || stop "$f was not built for macOS 26.0."
done
[ -f "$S" ] || stop "The voice engine's library is missing."
OTHER="$(find "$N" -type f \( -name '*.node' -o -name '*.dylib' -o -name '*.so' -o -name '*.so.*' -o -name '*.dll' -o -name '*.exe' \) -exec file {} + | grep -v 'Mach-O.*arm64' || true)"
[ -z "$OTHER" ] || stop "These are not for Apple silicon: $OTHER"
# Nothing about the person or Mac that made this may travel with it.
ME="$(id -un)"; BAD="$(cd "$J" && { grep -rlaiF -e "$HOME" -e "/Users/$ME" -e "$REPO" -e "$WORK" . || true; grep -rlaiwF -e "$ME" . || true; find . -iname "*$ME*"; } | sort -u)"
[ -z "$BAD" ] || stop "Your user name or a folder on this Mac is inside these files, so no archive was made:
$BAD"
[ -z "$(find "$J" \( -name data -maxdepth 1 -o -name .git -o -name .env -o -name '.DS_Store' -o -name '._*' \))" ] || stop "Something private or stray is in the copy."

say "5/5  Packing"
mkdir -p "$OUT"; OUT="$(cd "$OUT" && pwd)"
find "$J" -type d -exec chmod 755 {} +; find "$J" -type f -perm +111 -exec chmod 755 {} +; find "$J" -type f ! -perm +111 -exec chmod 644 {} +
find "$J" -exec touch -h -t 202601010000 {} + # one fixed date and one fixed order, so the sha depends only on what is inside
(cd "$WORK" && find jarvis -print0 | sort -z > list && tar --null --no-recursion --format ustar --uid 0 --gid 0 --uname root --gname wheel --no-xattrs --no-acls --no-fflags --no-mac-metadata -cf jarvis.tar -T list && gzip -9n jarvis.tar)
mkdir "$WORK/look"; tar -xzf "$WORK/jarvis.tar.gz" -C "$WORK/look"
for a in "${APPS[@]}"; do codesign --verify --deep --strict "$WORK/look/jarvis/$a" || stop "$a lost its signature in the archive."; done
for t in "${TOOLS[@]}"; do codesign --verify --strict "$WORK/look/jarvis/$t" || stop "$t lost its signature in the archive."; done
mv "$WORK/jarvis.tar.gz" "$OUT/$NAME"; SHA="$(shasum -a 256 "$OUT/$NAME" | cut -d' ' -f1)"
if [ -n "$VERSION" ]; then
  sed -e "s/^VERSION=.*/VERSION=\"$VERSION\"/" -e "s/^JARVIS_SHA=.*/JARVIS_SHA=\"$SHA\"/" "$REPO/install.sh" > "$WORK/install.sh"; cat "$WORK/install.sh" > "$REPO/install.sh"; echo "  install.sh now points at $VERSION"
fi
for a in "${APPS[@]}"; do echo "  $(codesign -dvvv "$J/$a" 2>&1 | sed -n 's/^CDHash=//p')  $a"; done # macOS keeps a person's permissions across an update only while these stay the same
echo "  file    $OUT/$NAME"
echo "  size    $(( $(stat -f %z "$OUT/$NAME") / 1000000 )) MB, $(( $(du -sk "$J" | cut -f1) / 1000 )) MB unpacked"
echo "  sha256  $SHA"
