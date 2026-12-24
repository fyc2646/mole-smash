<div align="center">

<img src="docs/icon.png" width="110" alt="The cat boxer">

# Mole Smash

**Get moving. Have fun.**

Punch, duck and jump in front of your laptop, and a boxing cat copies every move.

## [▶ Play now in your browser](https://gween1435.itch.io/mole-smash)

Free. Nothing to install, nothing to hold.

<a href="https://gween1435.itch.io/mole-smash"><img src="docs/play.gif" width="720" alt="A person in a living room plays in front of a laptop: they jump, slam both fists down, duck and punch, and the cat on the screen does the same"></a>

</div>

## Been sitting too long?

Stand up, smash some moles, and sit back down with your heart beating faster.

- **3-minute burst:** three quick rounds, then the Mole King. Fits into any break.
- **Endless:** no rests, faster and faster. How long can you last?

The harder you punch and the higher you jump, the more you score. Just don't hit the bunny.

<div align="center">
<img src="docs/plain.png" width="100" alt="Mole"><img src="docs/gold.png" width="100" alt="Golden mole"><img src="docs/helmet.png" width="100" alt="Helmet mole"><img src="docs/twin.png" width="100" alt="Twins"><img src="docs/tough.png" width="100" alt="Tough mole"><img src="docs/flyer.png" width="100" alt="Flying mole"><img src="docs/bunny.png" width="100" alt="Bunny"><img src="docs/king.png" width="100" alt="Mole King">
</div>

## How to play

1. [Open the game](https://gween1435.itch.io/mole-smash) in Chrome or Edge, on a laptop or computer with a camera.
2. Clear some space and step back about two metres (6 feet). The game shows you where to stand.
3. Hit the mole to start!

Your camera picture never leaves your computer.

## For developers

Plain JavaScript, and not a single picture or sound file: code draws and plays everything. [RTMPose](https://github.com/open-mmlab/mmpose/tree/main/projects/rtmpose) finds your body on ordinary processor cores, no graphics card needed.

```sh
web/build.sh            # builds the game into dist/web (on a Mac, with uv)
python3 web/serve.py    # shows it on http://localhost:8806
node web/play.mjs       # lets a simulated player test it (with Chrome)
```

The game is free software under the [GPL](LICENSE), version 3 or later. It contains RTMPose ([Apache 2.0](web/licenses/RTMPose.txt)), ONNX Runtime ([MIT](web/licenses/onnxruntime.txt)) and two [open fonts](FONTS-LICENSE.txt). The older tracker in [`body-tracker/`](body-tracker) needs models that are for [non-commercial use only](body-tracker/models/LICENSE); a [special permission](LICENSE-EXCEPTION.txt) lets you combine them with this code.
