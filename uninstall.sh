#!/bin/sh
# Stops Jarvis and removes what setup.sh added outside this folder. Your data/ folder stays, so delete it yourself if you want it gone.
for a in dashboard signin awake; do launchctl bootout "gui/$(id -u)/local.vesper.$a" 2>/dev/null; rm -f ~/Library/LaunchAgents/local.vesper.$a.plist; done
pkill -f "Jarvis Tab.app/Contents/MacOS/Tab" 2>/dev/null; pkill -f "Jarvis Ears.app/Contents/MacOS/Ears" 2>/dev/null; osascript -e 'quit app id "local.vesper.app"' 2>/dev/null
rm -rf /Applications/Jarvis.app
echo "Jarvis is removed. To also remove the AI model: ollama rm qwen3.5:9b"
