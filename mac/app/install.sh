#!/bin/sh
# Builds the Jarvis app, puts it in Applications, and has it open whenever you sign in to the Mac.
set -e
cd "$(dirname "$0")"
sw() { swiftc -O -target arm64-apple-macos26.0 -gnone -file-prefix-map "$PWD=." "$@"; } # runs on macOS 26.0 and up, with no folder names from this Mac inside
OUT=$(mktemp -d)/Jarvis.app; mkdir -p "$OUT/Contents/MacOS" "$OUT/Contents/Helpers" "$OUT/Contents/Resources"
cp Info.plist "$OUT/Contents/"; cp Jarvis.icns "$OUT/Contents/Resources/"
sw -swift-version 5 window.swift -o "$OUT/Contents/MacOS/Jarvis"
sw -swift-version 5 signin.swift -o "$OUT/Contents/Helpers/jarvis-signin"
codesign --force --sign - "$OUT/Contents/Helpers/jarvis-signin"; codesign --force --sign - "$OUT"
[ "$1" = "--build-only" ] && { echo "$OUT"; exit; }
AGENT=~/Library/LaunchAgents/local.vesper.signin.plist
launchctl bootout "gui/$(id -u)/local.vesper.signin" 2>/dev/null || true
rm -rf /Applications/Jarvis.app; cp -R "$OUT" /Applications/
cat > "$AGENT" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>local.vesper.signin</string>
<key>ProgramArguments</key><array><string>/Applications/Jarvis.app/Contents/Helpers/jarvis-signin</string></array>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ProcessType</key><string>Interactive</string>
</dict></plist>
P
sleep 1; launchctl bootstrap "gui/$(id -u)" "$AGENT"
