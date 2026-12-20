#!/bin/sh
# Builds the little player Jarvis speaks through. It needs no permissions.
set -e
cd "$(dirname "$0")"
swiftc -O -swift-version 5 mouth.swift -o mouth
