#!/bin/zsh
# Builds dist/web, the whole browser version in one folder for any web host, and dist/mole-smash-web.zip of it. The first time it downloads RTMPose and ONNX Runtime Web (50 MB); that needs uv.
# Hosts should send the two headers in _headers (itch.io: tick "SharedArrayBuffer support"). Without them the tracker works too, but on one processor core only.
set -e; cd "${0:a:h}"; out=../dist/web; ort=1.31.1; mm=https://download.openmmlab.com/mmpose/v1/projects/rtmposev1/onnx_sdk
fetch() { [ -f $2 ] && return; echo "Downloading ${2:t}"; curl -fL --progress-bar $1 -o $2.part; echo "$3  $2.part" | shasum -a 256 -c - >/dev/null || { echo "$2 is not what was expected"; rm $2.part; exit 1; }; mv $2.part $2; }
mkdir -p models ort
fetch https://cdn.jsdelivr.net/npm/onnxruntime-web@$ort/dist/ort.wasm.min.mjs ort/ort.wasm.min.mjs c21d9c326d453a4a61398270c804d5979e118540597cb0c07f7b3d64e6098234
fetch https://cdn.jsdelivr.net/npm/onnxruntime-web@$ort/dist/ort-wasm-simd-threaded.mjs ort/ort-wasm-simd-threaded.mjs 30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3
fetch https://cdn.jsdelivr.net/npm/onnxruntime-web@$ort/dist/ort-wasm-simd-threaded.wasm ort/ort-wasm-simd-threaded.wasm 4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d
for m in "small s 7f134165 0b3d2545ab048c403c3824af8320f0842c52570f5bc1b6745087749f4fef3a28" "tiny t 6020f8a6 de5fa6ef754e1b19a0f8199d53affef122813e30c580c48be87fcf86c4ec47a7"; do
  p=(${=m}); [ -f models/$p[1].onnx ] && continue; fetch $mm/rtmpose-$p[2]_simcc-body7_pt-body7-halpe26_700e-256x192-$p[3]_20230605.zip models/$p[1].zip $p[4]; unzip -qp models/$p[1].zip '*/end2end.onnx' > models/$p[1].full; rm models/$p[1].zip
  uv run -q --no-project --python 3.12 --with onnx --with numpy python shrink.py models/$p[1].full models/$p[1].onnx; rm models/$p[1].full
done
rm -rf $out ../dist/mole-smash-web.zip; mkdir -p $out/bench; cp ../*.js ../index.html ../*.ttf ../FONTS-LICENSE.txt ../LICENSE ../body-tracker/filter.js camera.js _headers $out/; cp ../body-tracker/bench/actor.js $out/bench/; cp -R models ort licenses $out/
sed -i '' "s|'\.\./|'./|g" $out/player.js $out/fake-player.js      # everything lives in one folder here
(cd $out && zip -qr ../mole-smash-web.zip .); du -sh $out ../dist/mole-smash-web.zip
