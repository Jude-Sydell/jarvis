#!/bin/sh
# Builds Jarvis.app, the small helper that reaches the calendar, the microphone and the on-device model.
set -e
cd "$(dirname "$0")"
sw() { swiftc -O -target arm64-apple-macos26.0 -gnone -file-prefix-map "$PWD=." "$@"; } # runs on macOS 26.0 and up, with no folder names from this Mac inside
rm -rf Jarvis.app && mkdir -p Jarvis.app/Contents/MacOS && cp Info.plist Jarvis.app/Contents/
sw -swift-version 5 main.swift -o Jarvis.app/Contents/MacOS/Jarvis
codesign --force --sign - Jarvis.app
sw chat.swift -o jarvis-chat
