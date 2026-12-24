#!/bin/bash
# Redo docs/play.gif: record a game with the simulated player, rebuild the player's body, render the room (about 8 minutes).
# make.sh record: only the recording; make.sh render: only the pictures, from the last recording.
# Needs Blender, ffmpeg and a python3 with numpy, scipy and Pillow. Works in demo/work, which can be deleted afterwards.
set -e; cd "$(dirname "$0")"; G=$PWD/..; V=$G/body-tracker/.venv/bin/python; mkdir -p work/P.app/Contents/MacOS work/f work/bl; cp *.py gif.sh rec.swift work/; cd work; echo "${PY:=python3}" > py; export PY
if [ "$1" != render ]; then
python3 - "$G" <<'P'
import sys
s=open(sys.argv[1]+'/body-tracker/server.py').read()
for a,b in [('HERE, SIZE = Path(__file__).parent, 288',f'HERE, SIZE = Path("{sys.argv[1]}/body-tracker").resolve(), 288\nLOG = open("body.f32", "wb")'),('    pose, shape, place, flat, sigma = net.run(OUT, feeds)\n','    began = time.time()\n    pose, shape, place, flat, sigma = net.run(OUT, feeds)\n    LOG.write(np.array([began], np.float64).tobytes() + np.concatenate([pose.ravel(), shape.ravel(), place.ravel(), [np.median(sigma)]]).astype(np.float32).tobytes()); LOG.flush()\n')]:
    assert s.count(a)==1,a; s=s.replace(a,b)
open('recserver.py','w').write(s)
P
swiftc -O rec.swift -o P.app/Contents/MacOS/p
cat > P.app/Contents/Info.plist <<'P'
<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>probe.play</string><key>CFBundleExecutable</key><string>p</string><key>CFBundlePackageType</key><string>APPL</string><key>NSCameraUsageDescription</key><string>probe</string></dict></plist>
P
codesign -s - -f P.app; $V recserver.py 8803 > server.log 2>&1 & SRV=$!; trap 'kill $SRV 2>/dev/null' EXIT; until curl -s -o /dev/null http://localhost:8803/mole-smash/; do sleep 0.5; done
./P.app/Contents/MacOS/p 'http://localhost:8803/mole-smash/?fake#mix' 24 "$(cat ../play.js)"
kill $SRV; [ "$1" = record ] && exit; fi
$V body.py; $PY dress.py 4.5 15.3 20
export BLENDER_USER_RESOURCES=$PWD/bl RT=0; B="/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P scene.py --"; $B all 960 48 0:108:1 > r1.log 2>&1 & A=$!; sleep 1; $B all 960 48 108:216:1 > r2.log 2>&1; wait $A
$PY join.py all joined 960; ./gif.sh 720 224 "$G/docs/play.gif"
