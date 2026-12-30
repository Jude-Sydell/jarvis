#!/bin/bash
# Installs Jarvis on an Apple silicon Mac, or updates him. Nothing else has to be on the Mac first:
#   curl -fsSL https://raw.githubusercontent.com/Jude-Sydell/jarvis/main/install.sh | bash
# Everything goes into ~/Library/Application Support/Jarvis, plus Jarvis.app in Applications and a few LaunchAgents. No password is needed.
# Run it again to update or repair. Your data is kept, and the old copy stays until the new one answers.
# --replace switches over from a copy that setup.sh made. That copy's folder is left alone.
# JARVIS_AUTO=1 is how Jarvis updates himself (update.mjs): the same steps, but his window is only touched if the app itself changed, and stays closed if it was.
#
# For testing: JARVIS_BASE, JARVIS_APPS and JARVIS_AGENTS move the install folder, Applications and LaunchAgents. JARVIS_ARCHIVE is a local archive
# to use instead of the release, checked against JARVIS_SHA from the environment. JARVIS_DRY=1 prints what would be started, stopped and opened
# instead of doing it, and skips the port check. JARVIS_DRY=down does the same and pretends the new copy never answers.
TEST_SHA="${JARVIS_SHA:-}"
# scripts/package.sh --stamp fills in these two.
VERSION="v1.1.1"
JARVIS_SHA="1b086bd7761be3766ceea2f1741154ee6543364314ce2e2fee2f54837b2fbb04"
# Official builds, from nodejs.org (SHASUMS256.txt) and Ollama's GitHub release (sha256sum.txt).
NODE_VERSION="v24.24.0"
NODE_SHA="a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14"
OLLAMA_VERSION="0.40.23"
OLLAMA_SHA="db9a87f4340ab65a2231d728f15a44cb63532c6882994dc3bdb16469e53093ed"
OLLAMA_MIN="0.22.0" # the oldest Ollama that qwen3.5:9b says it runs on

say() { printf '\n\033[1m%s\033[0m\n' "$1"; }
note() { printf '  %s\n' "$1"; }
stop() { printf '\n\033[31m%s\033[0m\n' "$1" >&2; exit 1; }
real() { [ -z "$DRY" ] || { note "(dry run) $*"; return 1; }; }

# Deletes one folder or file, only inside the places this script owns, and never one that holds someone's data.
zap() {
  [ -e "$1" ] || [ -L "$1" ] || return 0
  case "$1" in *//*|*/../*|*/..) stop "Refusing to delete $1.";; "$BASE"/app|"$BASE"/app.new|"$BASE"/app.old|"$BASE"/runtime/?*|"$BASE"/download|*/.Jarvis.app.new|*/.Jarvis.app.old) ;; *) stop "Refusing to delete $1.";; esac
  [ "$1" = "$BASE/app.new" ] || [ ! -d "$1/data" ] || [ -L "$1/data" ] || stop "There is a data folder inside $1, so I left it alone. Move it somewhere safe and run this again."
  rm -rf "$1"
}
good() { [ -f "$1" ] && [ "$(shasum -a 256 "$1" | cut -d' ' -f1)" = "$2" ]; }
# Downloads to a .part file, carries on where it stopped, and only keeps the file if its sha256 is right.
fetch() { # name, address, sha256, file
  local f="$DL/$4" n=0 bad=0 rc bar=-sS; [ -t 2 ] && bar='-#'
  good "$f" "$3" && return; rm -f "$f"
  while [ $n -lt 6 ]; do
    [ $n = 0 ] || { note "The download stopped. Trying again."; sleep $n; }; n=$((n + 1)); rc=0
    curl -q -fL $bar --proto '=https' --proto-redir '=https' --connect-timeout 20 --speed-limit 1000 --speed-time 30 -C - -o "$f.part" "$2" || rc=$?
    if good "$f.part" "$3"; then mv "$f.part" "$f"; return; fi
    case $rc in
      0) rm -f "$f.part"; bad=$((bad + 1)); [ $bad -lt 2 ] || stop "$1 does not match its checksum, so I did not use it. Nothing was installed or changed. Try again later, or on another network.";;
      22|33|36) rm -f "$f.part";; # the server will not carry on from here, so start over
    esac
  done
  stop "Could not download $1. Check your internet connection, then run the same command again. It carries on where it stopped."
}
unpack() { zap "$2.new"; mkdir -p "$2.new" && tar -xzf "$1" -C "$2.new" --strip-components "$3" || stop "Could not unpack $(basename "$1"). Is the disk full? Your Jarvis was not changed."; }
swap() { zap "$1.old"; [ ! -e "$1" ] || mv "$1" "$1.old" || return 1; mv "$1.new" "$1"; }
unswap() { [ -e "$1.old" ] || return 0; zap "$1"; mv "$1.old" "$1"; }
heal() { [ -e "$1" ] || [ ! -e "$1.old" ] || mv "$1.old" "$1"; } # an earlier run was cut off halfway through a swap

x() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }
agent() { # name, log, more keys, then the program and its arguments
  local f="$AGENTS/$1.plist" name="$1" log="$2" more="$3" a; shift 3
  { echo '<?xml version="1.0" encoding="UTF-8"?>'; echo '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">'
    echo '<plist version="1.0"><dict>'; echo "<key>Label</key><string>$name</string>"
    echo '<key>ProgramArguments</key><array>'; for a in "$@"; do echo "<string>$(x "$a")</string>"; done; echo '</array>'
    [ -z "$more" ] || echo "$more"
    [ -z "$log" ] || echo "<key>StandardOutPath</key><string>$(x "$log")</string><key>StandardErrorPath</key><string>$(x "$log")</string>"
    echo '<key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>10</integer><key>ProcessType</key><string>Interactive</string>'
    echo '</dict></plist>'; } > "$f.new" && plutil -lint -s "$f.new" || return 1
  if cmp -s "$f.new" "$f"; then rm -f "$f.new"; else mv "$f.new" "$f"; fi # an unchanged one is left alone, so macOS doesn't announce it again
}
argument() { plutil -extract "ProgramArguments.$2" raw -o - "$AGENTS/$1.plist" 2>/dev/null; }
start() {
  real "start $1" || return 0; local n
  launchctl enable "$GUI/$1" 2>/dev/null
  for n in 1 2 3 4 5 6 7 8 9 10; do launchctl bootstrap "$GUI" "$AGENTS/$1.plist" 2>/dev/null && return; sleep 1; done; return 1
}
halt() {
  real "stop $1" || return 0; local n
  launchctl bootout "$GUI/$1" 2>/dev/null
  for n in 1 2 3 4 5 6 7 8 9 10; do launchctl print "$GUI/$1" >/dev/null 2>&1 || return 0; sleep 1; done
}
quit() { # every program that runs from this path
  real "quit $1*" || return 0; local pid args
  ps -axww -o pid=,args= | while read -r pid args; do case "$args" in "$1"*) kill "$pid" 2>/dev/null;; esac; done
}
answers() { # seconds: does Jarvis answer?
  [ "$DRY" != down ] || return 1; real "wait for http://localhost:4477" || return 0; local n=0
  while [ $n -lt "$1" ]; do curl -q --noproxy "*" -sf -m 5 -o /dev/null http://localhost:4477/ && return; sleep 1; n=$((n + 1)); done; return 1
}
ollama_version() { curl -q --noproxy "*" -s -m 3 http://127.0.0.1:11434/api/version 2>/dev/null | sed -n 's/.*"version" *: *"\([^"]*\)".*/\1/p'; }
older() { # is version $1 older than $2?
  [ "$1" != "$2" ] && [ "$(printf '%s\n%s\n' "${1%%-*}" "$2" | sort -t. -k1,1n -k2,2n -k3,3n | head -1)" != "$2" ]
}
listener() { lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null | head -1; }
app_id() { plutil -extract CFBundleIdentifier raw -o - "$1/Contents/Info.plist" 2>/dev/null; }

# macOS ties the microphone, screen and other permissions to a helper's exact bytes. If its source did not change, the copy the person already said yes to is kept.
# To send out a rebuilt helper anyway, raise CFBundleVersion in its Info.plist.
keep() { # folder, app
  local old="$BASE/app/$1" new="$BASE/app.new/$1" f
  [ -d "$old/$2" ] && [ -d "$new/$2" ] && ! diff -rq "$old/$2" "$new/$2" >/dev/null 2>&1 || return 0
  for f in "$old"/*.swift "$old"/*.plist "$old"/*.icns "$new"/*.swift "$new"/*.plist "$new"/*.icns; do
    [ -f "$f" ] || continue; f="$(basename "$f")"; cmp -s "$old/$f" "$new/$f" || return 0
  done
  codesign --verify --deep --strict "$old/$2" 2>/dev/null || return 0
  cp -R "$old/$2" "$new/.kept" && rm -rf "${new:?}/$2" && mv "$new/.kept" "$new/$2"
}

# Where Jarvis.app goes: Applications, or the one in the home folder if that is not ours to write to or holds some other Jarvis.
place() {
  local d; for d in "$APPS" "$HOME/Applications"; do
    [ "$d" = "$APPS" ] || mkdir -p "$d" 2>/dev/null; [ -d "$d" ] && [ -w "$d" ] || continue
    [ ! -e "$d/Jarvis.app" ] || { [ "$(app_id "$d/Jarvis.app")" = local.vesper.app ] && [ -w "$d/Jarvis.app" ]; } || continue
    APP="$d/Jarvis.app"; return
  done; APP=""
}
put_app() {
  [ -n "$APP" ] || return 1; local from="$BASE/app/mac/app/Jarvis.app" d; d="$(dirname "$APP")"
  diff -rq "$from" "$APP" >/dev/null 2>&1 && return
  zap "$d/.Jarvis.app.new"; zap "$d/.Jarvis.app.old"; cp -R "$from" "$d/.Jarvis.app.new" || return 1
  halt local.vesper.signin; quit "$APP/Contents/"
  [ ! -e "$APP" ] || mv "$APP" "$d/.Jarvis.app.old" || return 1
  mv "$d/.Jarvis.app.new" "$APP" || { mv "$d/.Jarvis.app.old" "$APP"; return 1; }
  zap "$d/.Jarvis.app.old"
}

# Runs however the script ends. If the new copy was put in but never answered, the old one goes back.
finish() {
  local rc=$?; trap - EXIT; trap '' INT TERM HUP
  if [ "$STAGE" = swapped ] && { [ -e "$BASE/app.old" ] || [ -f "$BACKUP" ]; }; then
    STAGE=""; say "The new copy did not start, so I am putting the old one back."
    halt local.vesper.dashboard; quit "$BASE/app/mac/"
    [ ! -e "$BASE/runtime/ollama.old" ] || halt local.vesper.ollama
    unswap "$BASE/app"; unswap "$BASE/runtime/node"
    [ ! -e "$BASE/runtime/ollama.old" ] || { unswap "$BASE/runtime/ollama"; start local.vesper.ollama; }
    [ ! -f "$BACKUP" ] || mv "$BACKUP" "$AGENTS/local.vesper.dashboard.plist"
    start local.vesper.dashboard && note "The old one is back." || note "The old one is back in place, but did not start. Log out and in again."
  fi
  [ -z "$LOCK" ] || rm -rf "${LOCK:?}"
  exit $rc
}

main() {
  set -u; PATH=/usr/bin:/bin:/usr/sbin:/sbin; export PATH; cd / || exit 1; umask 022
  local REPLACE="" a; for a in "$@"; do case "$a" in --replace) REPLACE=1;; *) stop "I don't know the option $a. The only one is --replace.";; esac; done
  case "${HOME:-}" in /?*) ;; *) stop "Your home folder is not set, so I don't know where to put Jarvis.";; esac
  BASE="${JARVIS_BASE:-$HOME/Library/Application Support/Jarvis}"; BASE="${BASE%/}"; APPS="${JARVIS_APPS:-/Applications}"; AGENTS="${JARVIS_AGENTS:-$HOME/Library/LaunchAgents}"; DRY="${JARVIS_DRY:-}"; AUTO="${JARVIS_AUTO:-}"
  case "$BASE" in /?*/?*) ;; *) stop "JARVIS_BASE has to be a full path to a folder of its own.";; esac
  DL="$BASE/download"; GUI="gui/$(id -u)"; STAGE=""; LOCK=""; BACKUP="$BASE/previous.plist"; APP=""
  local LINE='curl -fsSL https://raw.githubusercontent.com/Jude-Sydell/jarvis/main/install.sh | bash'

  say "1/5  Checking this Mac"
  [ "$(uname)" = Darwin ] || stop "Jarvis runs on macOS only."
  [ "$(id -u)" != 0 ] || stop "Please run this without sudo, as yourself. Jarvis does not need an administrator."
  [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ] || stop "Jarvis needs a Mac with Apple silicon (M1 or later). This one has an Intel processor." # true under Rosetta too
  local OS; OS="$(SYSTEM_VERSION_COMPAT=0 sw_vers -productVersion)"; [ "${OS%%.*}" -ge 26 ] 2>/dev/null || stop "Jarvis needs macOS 26 or newer, and this Mac has $OS. Update it in System Settings, General, Software Update."
  local MEM=$(( $(sysctl -n hw.memsize) / 1073741824 )); [ "$MEM" -ge 16 ] || note "Heads up: this Mac has $MEM GB of memory. 16 GB or more is recommended, so answers may be slow."
  local SHA="$JARVIS_SHA" ARCHIVE="${JARVIS_ARCHIVE:-}"; [ -z "$ARCHIVE" ] || SHA="$TEST_SHA"
  [ -n "$SHA" ] || stop "This copy of the installer has no finished release to download yet. Please use the command from the README."

  # Who is running Jarvis now? A copy that lives somewhere else is not touched unless asked.
  local NOW=""; if [ -e "$AGENTS/local.vesper.dashboard.plist" ]; then NOW="$(argument local.vesper.dashboard 1)" || NOW=""; NOW="${NOW:-an unknown place}"
  elif [ -z "$DRY" ]; then NOW="$(launchctl print "$GUI/local.vesper.dashboard" 2>/dev/null | sed -n 's/^[[:space:]]*\(\/.*server\.mjs\)$/\1/p' | head -1)"; fi
  NOW="${NOW%/server.mjs}"; local OTHER=""
  [ -z "$NOW" ] || [ "$NOW" = "$BASE/app" ] || [ "$NOW" -ef "$BASE/app" ] || OTHER="$NOW"
  if [ -n "$OTHER" ] && [ -z "$REPLACE" ]; then
    say "Jarvis is already set up on this Mac, so nothing was changed."
    note "He runs from: $OTHER"
    note "To update that copy, run git pull and then ./setup.sh in that folder."
    note "To switch to this version instead, run:"; note "  $LINE -s -- --replace"
    note "That starts fresh. Your data folder is not moved: it stays at $OTHER/data, and the old folder is left alone."
    exit 1
  fi
  local p pid args; if [ -z "$DRY" ]; then
    for p in 4477 4478; do
      pid="$(listener $p)"; [ -n "$pid" ] || nc -z 127.0.0.1 $p >/dev/null 2>&1 || continue
      args=""; [ -z "$pid" ] || args="$(ps -ww -o args= -p "$pid")"
      if [ -n "$NOW" ]; then case "$args" in *"$NOW/server.mjs"*) continue;; esac; fi
      stop "Another program is using port $p, which Jarvis needs: ${args:-one that belongs to another user on this Mac}
Quit it, then run this again. Nothing was changed."
    done
  fi

  # Ollama runs the AI. One that already answers is used as it is; otherwise Jarvis brings his own, which shares the same models folder.
  # A models folder chosen when he was installed is kept, also when he updates himself and nothing tells him about it.
  [ -n "${OLLAMA_MODELS:-}" ] || OLLAMA_MODELS="$(plutil -extract EnvironmentVariables.OLLAMA_MODELS raw -o - "$AGENTS/local.vesper.ollama.plist" 2>/dev/null)" || OLLAMA_MODELS=""
  local OURS="" HAVE; [ "$(argument local.vesper.ollama 0)" != "$BASE/runtime/ollama/ollama" ] || OURS=1
  HAVE="$(ollama_version)"
  if [ -n "$OURS" ] && [ -n "$HAVE" ] && [ -z "$DRY" ]; then
    pid="$(listener 11434)"; [ -z "$pid" ] || case "$(ps -ww -o args= -p "$pid")" in ""|"$BASE/runtime/ollama/"*) ;; *) OURS="";; esac # you have since added your own
  fi
  [ -n "$HAVE" ] || [ -n "$DRY" ] || ! nc -z 127.0.0.1 11434 >/dev/null 2>&1 || stop "Another program is using port 11434, which Ollama needs, and it is not answering like Ollama. Quit it, then run this again. Nothing was changed."
  local SUPPLY=1; [ -z "$HAVE" ] || [ -n "$OURS" ] || SUPPLY=""
  [ -n "$SUPPLY" ] || note "Using the Ollama you already have ($HAVE)."

  local BRAIN="" NEED=2 AT="$BASE" FREE
  [ ! -s "${OLLAMA_MODELS:-$HOME/.ollama/models}/manifests/registry.ollama.ai/library/qwen3.5/9b" ] || BRAIN=1
  [ -n "$BRAIN" ] || ! curl -q --noproxy "*" -s -m 3 http://127.0.0.1:11434/api/tags 2>/dev/null | grep -q '"qwen3.5:9b"' || BRAIN=1
  if [ -z "$BRAIN" ]; then # less what an earlier, unfinished download already took
    local PART; PART=$(( $(find "${OLLAMA_MODELS:-$HOME/.ollama/models}/blobs" -name '*-partial*' -exec du -k {} + 2>/dev/null | awk '{ n += $1 } END { print n + 0 }') / 1048576 )); [ "$PART" -le 8 ] || PART=8; NEED=$((NEED + 8 - PART))
  fi
  [ -s "$BASE/data/voice/turbo/language_model_q4.onnx_data" ] || NEED=$((NEED + 1))
  while [ ! -d "$AT" ]; do AT="$(dirname "$AT")"; done
  FREE=$(( $(df -kP "$AT" | awk 'END { print $4 }') / 1048576 )); [ "$FREE" -ge "$NEED" ] || stop "Jarvis needs about $NEED GB of free space, and this Mac has $FREE GB. Make some room, then run this again. Nothing was changed."
  if [ -d "$BASE/app/data" ] && [ ! -L "$BASE/app/data" ]; then stop "Your data is in $BASE/app/data, where an update would replace it. Move that folder to $BASE/data, then run this again."; fi
  note "All good."

  mkdir -p "$BASE/data" "$BASE/runtime" "$DL" "$AGENTS" || stop "Could not make $BASE."
  if ! mkdir "$BASE/.installing" 2>/dev/null; then
    pid="$(cat "$BASE/.installing/pid" 2>/dev/null)"; [ -z "$pid" ] || ! kill -0 "$pid" 2>/dev/null || stop "Jarvis is already being installed in another window. Let that one finish."
  fi
  LOCK="$BASE/.installing"; echo $$ > "$LOCK/pid"; trap finish EXIT; trap 'exit 130' INT TERM HUP
  chmod 700 "$BASE/data"; rm -f "$BACKUP"; heal "$BASE/app"; heal "$BASE/runtime/node"; heal "$BASE/runtime/ollama"

  say "2/5  Downloading"
  local NEWNODE="" NEWOLLAMA=""
  if [ "$(cat "$BASE/runtime/node/.sha" 2>/dev/null)" != "$NODE_SHA" ] || [ "$("$BASE/runtime/node/bin/node" -v 2>/dev/null)" != "$NODE_VERSION" ]; then
    NEWNODE="node-$NODE_VERSION-darwin-arm64"; note "Node.js, which Jarvis is written for (53 MB)"
    fetch Node.js "https://nodejs.org/dist/$NODE_VERSION/$NEWNODE.tar.gz" "$NODE_SHA" "$NEWNODE.tar.gz"
  fi
  if [ -n "$SUPPLY" ] && { [ "$(cat "$BASE/runtime/ollama/.sha" 2>/dev/null)" != "$OLLAMA_SHA" ] || [ ! -x "$BASE/runtime/ollama/ollama" ]; }; then
    NEWOLLAMA="ollama-$OLLAMA_VERSION.tgz"; note "Ollama, which runs the AI on your Mac (194 MB)"
    fetch Ollama "https://github.com/ollama/ollama/releases/download/v$OLLAMA_VERSION/ollama-darwin.tgz" "$OLLAMA_SHA" "$NEWOLLAMA"
  fi
  note "Jarvis $VERSION"
  local JAR; JAR="jarvis-$(printf %.12s "$SHA").tar.gz"
  if [ -n "$ARCHIVE" ]; then cp "$ARCHIVE" "$DL/$JAR" || stop "Could not read $ARCHIVE."; good "$DL/$JAR" "$SHA" || { rm -f "$DL/$JAR"; stop "Jarvis does not match its checksum, so I did not use it. Nothing was installed or changed."; }
  else fetch Jarvis "https://github.com/Jude-Sydell/jarvis/releases/download/$VERSION/jarvis-mac-arm64.tar.gz" "$SHA" "$JAR"; fi

  say "3/5  Unpacking"
  if [ -n "$NEWNODE" ]; then
    zap "$BASE/runtime/node.new"; mkdir -p "$BASE/runtime/node.new"
    tar -xzf "$DL/$NEWNODE.tar.gz" -C "$BASE/runtime/node.new" --strip-components 1 "$NEWNODE/bin/node" "$NEWNODE/LICENSE" || stop "Could not unpack Node.js. Is the disk full? Your Jarvis was not changed."
    [ "$("$BASE/runtime/node.new/bin/node" -v 2>/dev/null)" = "$NODE_VERSION" ] || stop "Node.js does not run on this Mac. Your Jarvis was not changed."
    echo "$NODE_SHA" > "$BASE/runtime/node.new/.sha"
  fi
  if [ -n "$NEWOLLAMA" ]; then
    unpack "$DL/$NEWOLLAMA" "$BASE/runtime/ollama" 0
    "$BASE/runtime/ollama.new/ollama" --version 2>/dev/null | grep -qF "$OLLAMA_VERSION" || stop "Ollama does not run on this Mac. Your Jarvis was not changed."
    echo "$OLLAMA_SHA" > "$BASE/runtime/ollama.new/.sha"
  fi
  unpack "$DL/$JAR" "$BASE/app" 1
  [ -f "$BASE/app.new/server.mjs" ] && [ -d "$BASE/app.new/node_modules" ] && [ -d "$BASE/app.new/mac/app/Jarvis.app" ] && [ ! -e "$BASE/app.new/data" ] || stop "The download is not a complete Jarvis. Your Jarvis was not changed."
  ln -s ../data "$BASE/app.new/data" || stop "Could not finish unpacking. Your Jarvis was not changed."
  keep mac Jarvis.app; keep mac/ears "Jarvis Ears.app"; keep mac/tab "Jarvis Tab.app"; keep mac/photos "Jarvis Photos.app"; keep mac/app Jarvis.app
  note "Done."

  say "4/5  Starting Jarvis"
  place
  [ ! -e "$AGENTS/local.vesper.dashboard.plist" ] || cp "$AGENTS/local.vesper.dashboard.plist" "$BACKUP" || stop "Could not write to $BASE. Your Jarvis was not changed."
  # Was the AI model here before Jarvis brought Ollama? Then uninstall.sh will not delete it.
  [ -z "$NEWOLLAMA" ] || [ -e "$BASE/runtime/ollama" ] || [ -z "$BRAIN" ] || : > "$BASE/runtime/had-brain"
  STAGE=swapped
  halt local.vesper.dashboard; [ -z "$NOW" ] || quit "$NOW/mac/" # the server opens its helpers again
  swap "$BASE/app" || stop "Could not put the new copy in place."
  [ -z "$NEWNODE" ] || swap "$BASE/runtime/node" || stop "Could not put Node.js in place."
  if [ -n "$SUPPLY" ]; then
    if [ -n "$NEWOLLAMA" ]; then halt local.vesper.ollama; swap "$BASE/runtime/ollama" || stop "Could not put Ollama in place."; fi
    if [ -n "$NEWOLLAMA" ] || [ -z "$HAVE" ]; then
      agent local.vesper.ollama "$BASE/runtime/ollama.log" "<key>EnvironmentVariables</key><dict><key>OLLAMA_HOST</key><string>127.0.0.1:11434</string>${OLLAMA_MODELS:+<key>OLLAMA_MODELS</key><string>$(x "$OLLAMA_MODELS")</string>}</dict>" "$BASE/runtime/ollama/ollama" serve || stop "Could not write to $AGENTS."
      halt local.vesper.ollama; start local.vesper.ollama || note "Ollama did not start. Jarvis will work, but he cannot think until it does. Log out and in again."
    fi
  elif [ -e "$AGENTS/local.vesper.ollama.plist" ]; then # you have your own now, so Jarvis's is not needed
    halt local.vesper.ollama; rm -f "$AGENTS/local.vesper.ollama.plist"; zap "$BASE/runtime/ollama"
  fi
  # JARVIS_APP tells the server where Jarvis.app is, for a Mac where it could not go into Applications.
  agent local.vesper.dashboard "$BASE/data/vesper.log" "<key>WorkingDirectory</key><string>$(x "$BASE/app")</string>
<key>EnvironmentVariables</key><dict><key>PATH</key><string>$(x "$BASE/runtime/node/bin"):/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string><key>JARVIS_APP</key><string>$(x "${APP:-/Applications/Jarvis.app}")</string></dict>" \
    "$BASE/runtime/node/bin/node" "$BASE/app/server.mjs" || stop "Could not write to $AGENTS."
  start local.vesper.dashboard || stop "macOS would not start Jarvis. Log in on the Mac itself, not over a remote connection, then run this again."
  answers 60 || stop "Jarvis did not answer after a minute. The reason should be at the end of: $BASE/data/vesper.log"
  STAGE=done; zap "$BASE/app.old"; zap "$BASE/runtime/node.old"; zap "$BASE/runtime/ollama.old"; zap "$DL"; rm -f "$BACKUP"
  note "He is awake."

  say "5/5  Adding Jarvis to Applications"
  if [ -n "$AUTO" ]; then # nobody asked, so nothing opens that wasn't open
    local WAS="" SAME=""; ! ps -axww -o args= | grep -qF "$APP/Contents/MacOS/" || WAS=1; [ -z "$APP" ] || ! diff -rq "$BASE/app/mac/app/Jarvis.app" "$APP" >/dev/null 2>&1 || SAME=1
    if [ -z "$SAME" ] && put_app; then
      [ -z "$WAS" ] || ! real "open $APP" || { sleep 1; open -g "$APP"; sleep 3; }
      agent local.vesper.signin "" "" "$APP/Contents/Helpers/jarvis-signin" && { halt local.vesper.signin; start local.vesper.signin; }
    fi
    say "Updated to $VERSION."; return 0
  fi
  if put_app; then
    note "$APP"; quit "$APP/Contents/MacOS/"; if real "open $APP"; then sleep 1; open "$APP"; sleep 3; fi # open before the sign-in helper starts, so it does not open him a second time
    agent local.vesper.signin "" "" "$APP/Contents/Helpers/jarvis-signin" && { halt local.vesper.signin; start local.vesper.signin; } || note "Jarvis will not open by himself when you sign in. Open him from Applications."
  else
    note "The app could not be added, so Jarvis opens in your browser instead."; if real "open http://localhost:4477"; then open http://localhost:4477; fi
  fi

  say "Done. Jarvis is open. He is also at http://localhost:4477 in any browser on this Mac."
  [ -n "$BRAIN" ] || note "His AI (about 7.6 GB) is still downloading in the background. Look around meanwhile: he can answer once it is here."
  if [ -z "$SUPPLY" ] && older "$HAVE" "$OLLAMA_MIN"; then note "Your Ollama ($HAVE) is too old for his AI, which needs $OLLAMA_MIN or newer. Please update Ollama from https://ollama.com, and he does the rest."; fi
  note "macOS will ask before he uses the microphone, speech recognition, your calendar, photos, screen or keyboard. Say yes to the ones you want."
  note "It may also say that background items were added. That is Jarvis, so he is ready when you sign in. It may name Node.js or Ollama, the parts that run him."
  [ -z "$OTHER" ] || note "Your old copy was left alone, with its data in $OTHER/data. This one starts fresh."
  note "He updates himself from now on, and keeps your data. To remove him:"
  note "  curl -fsSL https://raw.githubusercontent.com/Jude-Sydell/jarvis/main/uninstall.sh | bash"
}

# On the last line, so a download that was cut off does nothing.
{ main "$@" </dev/null; exit; }
