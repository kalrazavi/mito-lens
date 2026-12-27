#!/bin/zsh
# Copyright (c) 2026 Ali Razavi. All rights reserved. Owned and controlled solely by Ali Razavi: no licence check, no remote control, no backdoor. Terms: see the LICENSE file.
# Rebuilds Mito Lens.app from src/ and installs it in /Applications. Nothing is downloaded or installed besides this one app.
# The app itself is a small native window (src/launcher.swift, compiled here with the Swift that comes with the Mac's
# developer tools): it has its own Dock icon, starts the Python program if needed and shows its page.
set -e
cd "$(dirname "$0")"
grep -q 'let script = "mitolens.py"' src/launcher.swift || { echo "src/launcher.swift belongs to another app: not building"; exit 1; }
APP="build/Mito Lens.app"
rm -rf "$APP"; mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp src/*.py src/*.js src/index.html LICENSE "$APP/Contents/Resources/"
cp -R data tests "$APP/Contents/Resources/"
/usr/bin/swiftc -O -o "$APP/Contents/MacOS/Mito Lens" src/launcher.swift
if [ -f assets/icon_1024.png ]; then
  rm -rf build/icon.iconset; mkdir build/icon.iconset
  for s in 16 32 128 256 512; do
    sips -z $s $s assets/icon_1024.png --out build/icon.iconset/icon_${s}x${s}.png >/dev/null
    sips -z $((s*2)) $((s*2)) assets/icon_1024.png --out build/icon.iconset/icon_${s}x${s}@2x.png >/dev/null
  done
  iconutil -c icns build/icon.iconset -o "$APP/Contents/Resources/AppIcon.icns"
fi
cat > "$APP/Contents/Info.plist" <<'P'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>NSHumanReadableCopyright</key><string>Copyright (c) 2026 Ali Razavi. All rights reserved.</string>
<key>CFBundleName</key><string>Mito Lens</string>
<key>CFBundleDisplayName</key><string>Mito Lens</string>
<key>CFBundleIdentifier</key><string>local.mitolens</string>
<key>CFBundleExecutable</key><string>Mito Lens</string>
<key>CFBundleIconFile</key><string>AppIcon</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.5</string>
<key>CFBundleVersion</key><string>2</string>
<key>NSPrincipalClass</key><string>NSApplication</string>
<key>NSHighResolutionCapable</key><true/>
<key>LSApplicationCategoryType</key><string>public.app-category.healthcare-fitness</string>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
P
codesign --force --sign - "$APP" 2>/dev/null || true
osascript -e 'tell application id "local.mitolens" to quit' 2>/dev/null || true
pkill -f "Resources/mitolens.py" 2>/dev/null || true
rm -rf "/Applications/Mito Lens.app"
cp -R "$APP" "/Applications/Mito Lens.app"
open "/Applications/Mito Lens.app"
echo "installed"
