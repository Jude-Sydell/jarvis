#!/bin/sh
# Builds the little player Jarvis speaks through. It needs no permissions.
set -e
cd "$(dirname "$0")"
sw() { swiftc -O -target arm64-apple-macos26.0 -gnone -file-prefix-map "$PWD=." "$@"; } # runs on macOS 26.0 and up, with no folder names from this Mac inside
sw -swift-version 5 mouth.swift -o mouth
