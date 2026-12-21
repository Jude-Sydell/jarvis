#!/bin/sh
# Builds Jarvis Tab: the tab that drops from the top of the screen, and Jarvis's hands and eyes on this Mac.
# Its own app, so its screen and accessibility permissions are separate. Rebuilding makes macOS ask for both again.
set -e
cd "$(dirname "$0")"
sw() { swiftc -O -target arm64-apple-macos26.0 -gnone -file-prefix-map "$PWD=." "$@"; } # runs on macOS 26.0 and up, with no folder names from this Mac inside
A="Jarvis Tab.app"; mkdir -p "$A/Contents/MacOS" && cp Info.plist "$A/Contents/"
sw -swift-version 5 main.swift link.swift hands.swift anim.swift panel.swift preview.swift -o "$A/Contents/MacOS/Tab"
codesign --force --sign - "$A"
