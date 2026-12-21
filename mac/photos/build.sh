#!/bin/sh
# Builds the part of Jarvis that looks through Photos. It is its own app, so its permission is separate from the calendar and microphone.
# Rebuilding makes macOS ask for Photos access again.
set -e
cd "$(dirname "$0")"
sw() { swiftc -O -target arm64-apple-macos26.0 -gnone -file-prefix-map "$PWD=." "$@"; } # runs on macOS 26.0 and up, with no folder names from this Mac inside
A="Jarvis Photos.app"; mkdir -p "$A/Contents/MacOS" && cp Info.plist "$A/Contents/"
sw -swift-version 5 photos.swift -o "$A/Contents/MacOS/Jarvis"
codesign --force --sign - "$A"

sw alike.swift -o jarvis-alike
