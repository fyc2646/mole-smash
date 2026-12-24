#!/bin/zsh
# Builds dist/Mole Smash.app and a disk image to share. Needs Xcode's command line tools and the body tracker (body-tracker/setup.sh, once).
set -e; cd "${0:a:h}"; game=..; tracker=../body-tracker; app="$game/dist/Mole Smash.app"; lib=($tracker/.venv/lib/python*/site-packages/onnxruntime/capi/libonnxruntime.1.*.dylib)
rm -rf "$game/dist"; mkdir -p "$app/Contents/"{MacOS,Frameworks,Resources/{models,web/{mole-smash,bench}}}
cp $lib[1] "$app/Contents/Frameworks/libonnxruntime.1.dylib"; strip -x "$app/Contents/Frameworks/libonnxruntime.1.dylib" 2>/dev/null;      # names only a debugger needs
cp Info.plist "$app/Contents/"; cp $tracker/models/{tracker.onnx,mhr-body.onnx} "$app/Contents/Resources/models/"; cp $tracker/models/LICENSE "$app/Contents/Resources/models/LICENSE.txt"; cp $lib[1]:h:h/ThirdPartyNotices.txt "$app/Contents/Resources/onnxruntime-notices.txt"; cp $lib[1]:h:h/LICENSE "$app/Contents/Resources/onnxruntime-license.txt"
cp $game/*.js $game/index.html $game/*.ttf $game/FONTS-LICENSE.txt "$app/Contents/Resources/web/mole-smash/"; cp $tracker/{camera.js,filter.js} "$app/Contents/Resources/web/"; cp $tracker/bench/actor.js "$app/Contents/Resources/web/bench/"
icons=$(mktemp -d)/icon.iconset; mkdir $icons; for s in 16 32 128 256 512; do sips -z $s $s icon.png --out $icons/icon_${s}x$s.png >/dev/null; sips -z $((2 * s)) $((2 * s)) icon.png --out $icons/icon_${s}x$s@2x.png >/dev/null; done; iconutil -c icns $icons -o "$app/Contents/Resources/icon.icns"
swiftc -O -swift-version 5 -target arm64-apple-macos14 -I onnxruntime -L "$app/Contents/Frameworks" -Xlinker -rpath -Xlinker @executable_path/../Frameworks main.swift server.swift tracker.swift -o "$app/Contents/MacOS/Mole Smash"
codesign --force --sign "${SIGN:--}" "$app/Contents/Frameworks/libonnxruntime.1.dylib"; codesign --force --sign "${SIGN:--}" "$app"; codesign --verify --strict "$app"
stage=$(mktemp -d); cp -R "$app" $stage/; ln -s /Applications $stage/Applications; hdiutil create -quiet -volname "Mole Smash" -srcfolder $stage -format ULMO "$game/dist/Mole Smash.dmg"; rm -rf $stage; du -sh "$app" "$game/dist/Mole Smash.dmg"
