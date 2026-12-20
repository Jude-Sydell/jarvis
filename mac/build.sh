#!/bin/sh
# Builds Jarvis.app, the small helper that reaches the calendar, the microphone and the on-device model.
set -e
cd "$(dirname "$0")"
rm -rf Jarvis.app && mkdir -p Jarvis.app/Contents/MacOS && cp Info.plist Jarvis.app/Contents/
swiftc -O -swift-version 5 main.swift -o Jarvis.app/Contents/MacOS/Jarvis
codesign --force --sign - Jarvis.app
swiftc -O chat.swift -o jarvis-chat
