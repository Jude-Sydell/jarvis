#!/bin/sh
# Builds Jarvis Ears, the "Hey Jarvis" listener. Its own app, so its microphone permission is separate from Jarvis's.
# Rebuilding makes macOS ask for microphone and speech recognition access again.
set -e
cd "$(dirname "$0")"
sw() { swiftc -O -target arm64-apple-macos26.0 -gnone -file-prefix-map "$PWD=." "$@"; } # runs on macOS 26.0 and up, with no folder names from this Mac inside
A="Jarvis Ears.app"; mkdir -p "$A/Contents/MacOS" && cp Info.plist "$A/Contents/"
sw -swift-version 5 ears.swift -o "$A/Contents/MacOS/Ears"
codesign --force --sign - "$A"
