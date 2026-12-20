#!/bin/sh
# Builds the part of Jarvis that looks through Photos. It is its own app, so its permission is separate from the calendar and microphone.
# Rebuilding makes macOS ask for Photos access again.
set -e
cd "$(dirname "$0")"
A="Jarvis Photos.app"; mkdir -p "$A/Contents/MacOS" && cp Info.plist "$A/Contents/"
swiftc -O -swift-version 5 photos.swift -o "$A/Contents/MacOS/Jarvis"
codesign --force --sign - "$A"

swiftc -O alike.swift -o jarvis-alike
