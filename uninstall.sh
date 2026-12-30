#!/bin/bash
# Stops Jarvis and removes what installing him added. Works for the one-command install and for a copy made with setup.sh:
#   ./uninstall.sh          or          curl -fsSL https://raw.githubusercontent.com/Jude-Sydell/jarvis/main/uninstall.sh | bash
# Your data folder stays, and you are told where it is. Add --all to delete it too (with curl: | bash -s -- --all).
# For testing: JARVIS_BASE, JARVIS_APPS, JARVIS_AGENTS and JARVIS_DRY work as in install.sh.

say() { printf '\n\033[1m%s\033[0m\n' "$1"; }
note() { printf '  %s\n' "$1"; }
stop() { printf '\n\033[31m%s\033[0m\n' "$1" >&2; exit 1; }
real() { [ -z "$DRY" ] || { note "(dry run) $*"; return 1; }; }
argument() { plutil -extract "ProgramArguments.$2" raw -o - "$AGENTS/$1.plist" 2>/dev/null; }
# Deletes one folder, only from the list of things that are Jarvis's own.
zap() {
  [ -e "$1" ] || [ -L "$1" ] || return 0
  case "$1" in *//*|*/../*|*/..) stop "Refusing to delete $1.";; "$BASE"/app|"$BASE"/app.new|"$BASE"/app.old|"$BASE"/runtime|"$BASE"/download|"$BASE"/.installing|"$ROOT"/data|"$BASE"/data|/?*/Jarvis.app) ;; *) stop "Refusing to delete $1.";; esac
  rm -rf "$1" || note "Could not delete $1. You can put it in the Trash yourself."
}
drop() { # one background service, and its file
  local n=0; if real "stop $1"; then
    launchctl bootout "$GUI/$1" 2>/dev/null
    while [ $n -lt 10 ] && launchctl print "$GUI/$1" >/dev/null 2>&1; do sleep 1; n=$((n + 1)); done # so it writes nothing more
  fi
  rm -f "$AGENTS/$1.plist"
}
quit() { # every program that runs from this path
  real "quit $1*" || return 0; local pid args
  ps -axww -o pid=,args= | while read -r pid args; do case "$args" in "$1"*) kill "$pid" 2>/dev/null;; esac; done
}

main() {
  local HERE="" ALL="" a NOW="" ONE="" OURS="" d app="" MODEL="qwen3.5:9b"
  case "$0" in *uninstall.sh) HERE="$(cd "$(dirname "$0")" && pwd -P)"; [ -f "$HERE/server.mjs" ] || HERE="";; esac
  set -u; PATH=/usr/bin:/bin:/usr/sbin:/sbin; export PATH; cd / || exit 1
  for a in "$@"; do case "$a" in --all) ALL=1;; *) stop "I don't know the option $a. The only one is --all, which deletes your data too.";; esac; done
  [ "$(id -u)" != 0 ] || stop "Please run this without sudo, as yourself."
  case "${HOME:-}" in /?*) ;; *) stop "Your home folder is not set, so I don't know where Jarvis is.";; esac
  BASE="${JARVIS_BASE:-$HOME/Library/Application Support/Jarvis}"; BASE="${BASE%/}"; APPS="${JARVIS_APPS:-/Applications}"; AGENTS="${JARVIS_AGENTS:-$HOME/Library/LaunchAgents}"; DRY="${JARVIS_DRY:-}"; GUI="gui/$(id -u)"
  case "$BASE" in /?*/?*) ;; *) stop "JARVIS_BASE has to be a full path to a folder of its own.";; esac

  # Which Jarvis is this about? The folder this file is in, or else the one that runs on this Mac.
  if [ -e "$AGENTS/local.vesper.dashboard.plist" ]; then NOW="$(argument local.vesper.dashboard 1)" || stop "I can't read $AGENTS/local.vesper.dashboard.plist, so I don't know which Jarvis to remove. Nothing was changed."
  elif [ -z "$DRY" ]; then NOW="$(launchctl print "$GUI/local.vesper.dashboard" 2>/dev/null | sed -n 's/^[[:space:]]*\(\/.*server\.mjs\)$/\1/p' | head -1)"; fi
  NOW="${NOW%/server.mjs}"; ROOT="${HERE:-${NOW:-$BASE/app}}"
  if [ -n "$NOW" ] && [ "$NOW" != "$ROOT" ] && ! [ "$NOW" -ef "$ROOT" ]; then
    say "This folder is not the Jarvis that runs on this Mac, so nothing was changed."
    note "He runs from: $NOW"; note "To remove that one, run uninstall.sh in that folder. To remove only this copy, delete this folder: $ROOT"; exit 1
  fi
  if [ "$ROOT" = "$BASE/app" ] || [ "$ROOT" -ef "$BASE/app" ]; then ONE=1; ROOT="$BASE/app"; fi
  case "$ROOT" in /?*/?*) ;; *) stop "Jarvis runs from $ROOT, which is not a folder I can safely clean up. Nothing was changed.";; esac
  [ -n "$NOW" ] || [ -e "$ROOT" ] || [ -d "$BASE" ] || { say "Jarvis is not set up on this Mac."; exit 0; }

  say "Removing Jarvis"
  case "$(argument local.vesper.ollama 0)" in "$BASE/runtime/ollama/"*) OURS=1;; esac
  # The AI model lives with Ollama's other models. It is only deleted with --all, and only if Jarvis brought both Ollama and the model.
  local GONE=""
  if [ -n "$ONE" ] && [ -n "$ALL" ] && [ -n "$OURS" ] && [ ! -e "$BASE/runtime/had-brain" ]; then
    note "Deleting his AI model, $MODEL. Any other Ollama models are left alone."
    if real "delete the model $MODEL"; then curl -q --noproxy "*" -sf -m 60 -o /dev/null -X DELETE http://127.0.0.1:11434/api/delete -d "{\"model\":\"$MODEL\"}" && GONE=1; else GONE=1; fi
  fi

  d="$(argument local.vesper.signin 0)" && case "$d" in /?*/Jarvis.app/Contents/Helpers/jarvis-signin) app="${d%/Contents/Helpers/jarvis-signin}";; esac
  drop local.vesper.update; drop local.vesper.dashboard; drop local.vesper.signin # an update that is under way stops first
  [ "$(argument local.vesper.awake 0)" != /usr/bin/caffeinate ] || drop local.vesper.awake # from an older version
  [ -z "$ONE" ] || [ -z "$OURS" ] || drop local.vesper.ollama
  quit "$ROOT/mac/"
  for d in "$app" "$APPS/Jarvis.app" "$HOME/Applications/Jarvis.app"; do
    [ -n "$d" ] && [ "$(plutil -extract CFBundleIdentifier raw -o - "$d/Contents/Info.plist" 2>/dev/null)" = local.vesper.app ] || continue # some other app with the same name stays
    quit "$d/Contents/"; zap "$d"; note "Removed $d"
  done

  local DATA="$ROOT/data"
  if [ -n "$ONE" ]; then
    DATA="$BASE/data"
    # An update never leaves real data in here, but look before deleting.
    for d in "$BASE/app" "$BASE/app.old"; do if [ -d "$d/data" ] && [ ! -L "$d/data" ]; then note "There is a data folder inside $d, so that folder was left alone."; else zap "$d"; fi; done
    zap "$BASE/app.new"; zap "$BASE/runtime"; zap "$BASE/download"; zap "$BASE/.installing"; rm -f "$BASE/previous.plist"
    note "Removed his program files."
  fi
  if [ -n "$ALL" ]; then
    zap "$DATA"; [ -e "$DATA" ] || note "Deleted your data: $DATA"
    if [ -n "$ONE" ]; then rm -f "$BASE/.DS_Store"; rmdir "$BASE" 2>/dev/null; fi
  fi

  say "Jarvis is removed."
  [ ! -d "$DATA" ] || note "Your data (settings, chats and sign-ins, and his voice) is still in: $DATA
  Delete that folder if you want it gone too."
  [ -n "$ONE" ] || note "The code is still in: $ROOT"
  if [ -z "$GONE" ] && [ -s "${OLLAMA_MODELS:-$HOME/.ollama/models}/manifests/registry.ollama.ai/library/qwen3.5/9b" ]; then
    note "His AI model (about 7.6 GB) is still in your Ollama models, in case you use it elsewhere. To delete it: ollama rm $MODEL"
    [ -z "$OURS" ] || note "That needs Ollama, from https://ollama.com. If you never used Ollama yourself, you can delete the folder ${OLLAMA_MODELS:-$HOME/.ollama/models} instead."
  fi
  return 0
}

# On the last line, so a download that was cut off does nothing.
{ main "$@" </dev/null; exit; }
