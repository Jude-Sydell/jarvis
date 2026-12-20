#!/bin/sh
# Builds Jarvis Ears, the "Hey Jarvis" listener. Its own app, so its microphone permission is separate from Jarvis's.
# Rebuilding makes macOS ask for microphone and speech recognition access again.
set -e
cd "$(dirname "$0")"
A="Jarvis Ears.app"; mkdir -p "$A/Contents/MacOS" && cp Info.plist "$A/Contents/"
swiftc -O -swift-version 5 ears.swift -o "$A/Contents/MacOS/Ears"
codesign --force --sign - "$A"
