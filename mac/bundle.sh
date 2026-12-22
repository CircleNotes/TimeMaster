#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
app="dist/时间管理大师.app"
opts=()
if [[ "${1:-}" == test ]]; then
  app="dist/Test.app"
  opts=(-D TESTING tests/Native.swift)
fi
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" dist/Shixu.iconset dist/ModuleCache
cp dist/index.html dist/Licenses.txt "$app/Contents/Resources/"
cp mac/Info.plist "$app/Contents/"
if [[ "$app" == dist/Test.app ]]; then
  plutil -replace CFBundleIdentifier -string local.circle.shixu.smoketest "$app/Contents/Info.plist"
fi
if [[ ! -f dist/TimeMaster.icns || mac/Icon.swift -nt dist/TimeMaster.icns || mac/Logo.png -nt dist/TimeMaster.icns ]]; then
  swiftc -module-cache-path dist/ModuleCache mac/Icon.swift -o dist/icon-maker
  dist/icon-maker dist/Shixu.iconset
  iconutil -c icns -o dist/TimeMaster.icns dist/Shixu.iconset
fi
cp dist/TimeMaster.icns "$app/Contents/Resources/"
swiftc -O -parse-as-library -module-cache-path dist/ModuleCache -target arm64-apple-macosx14.0 mac/App.swift ${opts[@]+"${opts[@]}"} -o "$app/Contents/MacOS/Shixu"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
