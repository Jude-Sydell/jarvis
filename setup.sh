#!/bin/bash
# Sets Jarvis up on this Mac: the code's packages, the on-device brain and voice, the small Mac helpers, and a background service that keeps him running.
# This is for building him yourself from a clone. Most people want the one line in the README instead (install.sh), which needs none of the tools below.
# Safe to run again; it skips what is already done. Nothing here sends your data anywhere.
set -e
cd "$(dirname "$0")"; HERE="$PWD"; DATA="$HERE/data"; mkdir -p "$DATA/voice/turbo" "$DATA/voice/clips"; chmod 700 "$DATA"
say() { printf '\n\033[1m%s\033[0m\n' "$1"; }
stop() { printf '\n\033[31m%s\033[0m\n' "$1"; exit 1; }

say "1/7  Checking this Mac"
echo "This builds Jarvis from source. The one-line install in the README is easier and needs no other tools."
[ "$(uname)" = Darwin ] || stop "Jarvis runs on macOS only."
[ "$(uname -m)" = arm64 ] || echo "Heads up: Jarvis is built for Apple silicon (M1 or later). An Intel Mac will be very slow."
MEM=$(( $(sysctl -n hw.memsize) / 1073741824 )); [ "$MEM" -ge 16 ] || echo "Heads up: you have ${MEM} GB of memory. 16 GB or more is recommended."
command -v swiftc >/dev/null || { xcode-select --install 2>/dev/null || true; stop "Install Apple's Command Line Tools (a window should have opened), then run ./setup.sh again."; }
NODE=$(command -v node || true); [ -n "$NODE" ] || stop "Install Node.js 22 or newer from https://nodejs.org, then run ./setup.sh again."
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || stop "Node.js 22 or newer is needed (you have $(node -v)). Update it from https://nodejs.org."
command -v ollama >/dev/null || [ -x /Applications/Ollama.app/Contents/Resources/ollama ] || stop "Install Ollama from https://ollama.com (it runs the AI on your Mac), open it once, then run ./setup.sh again."
OLLAMA=$(command -v ollama || echo /Applications/Ollama.app/Contents/Resources/ollama)

say "2/7  Installing packages"
npm ci --no-audit --no-fund

say "3/7  Downloading the brain (Qwen3.5 9B, about 7.6 GB)"
"$OLLAMA" pull qwen3.5:9b

say "4/7  Downloading the voice (about 700 MB)"
B=https://huggingface.co/ResembleAI/chatterbox-turbo-ONNX/resolve/main
get() { [ -s "$2" ] || { echo "  $(basename "$2")"; curl -fL --retry 3 -o "$2.part" "$1" && mv "$2.part" "$2"; }; }
for f in tokenizer.json tokenizer_config.json config.json; do get "$B/$f" "$DATA/voice/turbo/$f"; done
for f in conditional_decoder_q4 embed_tokens_q4 language_model_q4 speech_encoder_q4; do get "$B/onnx/$f.onnx" "$DATA/voice/turbo/$f.onnx"; get "$B/onnx/$f.onnx_data" "$DATA/voice/turbo/$f.onnx_data"; done
for p in 254 256 287; do get "https://huggingface.co/kyutai/tts-voices/resolve/main/vctk/p${p}_023_enhanced.wav" "$DATA/voice/clips/p$p.wav"; done

say "5/7  A few questions (press Return to skip any)"
read -r -p "  Your name, for signing email drafts: " NAME || true
read -r -p "  Your school's Schoology address (like https://yourschool.schoology.com): " SCHOOLOGY || true
read -r -p "  Your Infinite Campus address (like https://yourdistrict.infinitecampus.org): " CAMPUS || true
read -r -p "  Your Infinite Campus district code (the word in the sign-in address after /portal/students/): " DISTRICT || true
NAME="$NAME" SCHOOLOGY="$SCHOOLOGY" CAMPUS="$CAMPUS" DISTRICT="$DISTRICT" node -e '
const fs = require("fs"), f = process.argv[1]; let c = {}; try { c = JSON.parse(fs.readFileSync(f, "utf8")); } catch {}
const e = process.env, site = v => { try { return v ? new URL(v.includes("://") ? v : "https://" + v).origin : ""; } catch { return ""; } };
if (e.NAME) c.name = e.NAME.trim(); c.sites ||= {}; if (site(e.SCHOOLOGY)) c.sites.schoology = site(e.SCHOOLOGY); if (site(e.CAMPUS)) c.sites.campus = site(e.CAMPUS); if (e.DISTRICT) c.sites.district = e.DISTRICT.trim().replace(/\.jsp$/, "");
fs.writeFileSync(f, JSON.stringify(c, null, 2), { mode: 0o600 });' "$DATA/config.json"

say "6/7  Building the Mac helpers"
sh mac/build.sh; sh mac/mouth/build.sh; sh mac/ears/build.sh; sh mac/tab/build.sh; sh mac/photos/build.sh

say "7/7  Starting Jarvis"
AGENT=~/Library/LaunchAgents/local.vesper.dashboard.plist; mkdir -p ~/Library/LaunchAgents
launchctl bootout "gui/$(id -u)/local.vesper.dashboard" 2>/dev/null || true
cat > "$AGENT" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>local.vesper.dashboard</string>
<key>ProgramArguments</key><array><string>$NODE</string><string>$HERE/server.mjs</string></array>
<key>WorkingDirectory</key><string>$HERE</string>
<key>EnvironmentVariables</key><dict><key>PATH</key><string>$(dirname "$NODE"):/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
<key>StandardOutPath</key><string>$DATA/vesper.log</string><key>StandardErrorPath</key><string>$DATA/vesper.log</string>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>10</integer><key>ProcessType</key><string>Interactive</string>
</dict></plist>
P
launchctl bootstrap "gui/$(id -u)" "$AGENT"
sh mac/app/install.sh
for i in $(seq 1 30); do curl -sf -o /dev/null http://localhost:4477/ && break; sleep 1; done
say "Done. Jarvis is at http://localhost:4477 and in your Applications folder."
echo "Next: open Sources on the globe to connect your calendar, email and school. The README explains each one."
echo "macOS will ask for the microphone, Calendar and (for the drop-down tab) Accessibility. Say yes to the ones you want."
open http://localhost:4477 2>/dev/null || true
