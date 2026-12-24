<div align="center">

<img src="docs/icon.png" width="120" alt="The cat boxer">

# Mole Smash

**Get moving. Have fun.**

Mole Smash turns three minutes of exercise into a game.<br>
Punch, duck and jump in front of your laptop's camera, and a boxing cat copies every move.

[**Download for Mac**](../../releases/latest) &nbsp;·&nbsp; [Who you will meet](#who-you-will-meet) &nbsp;·&nbsp; [How it works](#how-it-works) &nbsp;·&nbsp; [Build it](#build-it-yourself)

<img src="docs/play.gif" width="720" alt="A person in a living room plays in front of a laptop: they jump, slam both fists down, duck and punch, and the cat on the screen does the same">

<sub>The real game, played by a simulated player in a rendered living room. The large picture is the laptop's screen, enlarged.</sub>

</div>

## Why play

A workout is easy to put off. A quick game is not. Mole Smash is for the moment when you have been sitting too long: stand up, play a round, and go back to your day with your heart beating a little faster.

- **It is short.** The 3-minute burst has three rounds of 45 seconds with a breather in between, then a final fight against the Mole King. It fits into any break.
- **Or it never stops.** Endless has no rests and gets faster every 30 seconds, up to level 10. Step out of the picture for a break, stay out when you have had enough.
- **Your whole body plays.** You punch, duck, jump and slam both fists down, and you are too busy chasing moles to count repetitions.
- **Effort pays off.** Faster punches and higher jumps score more, so there is always a reason to give it a little extra.
- **It is easy to start.** Bending your knees counts as a duck, and a small hop clears a barrel. Each time you beat the king, the next game gets a bit quicker, and he gets tougher.
- **You see yourself improve.** The game remembers your best scores, your fastest punch and your highest jump, and tells you when you beat them.
- **It stays private.** Everything runs on your computer. No account, no internet needed on the Mac. No video is stored or sent anywhere.

## Play

1. [Download the disk image](../../releases/latest) (70 MB), open it, and drag Mole Smash to Applications.
2. The first time, macOS stops the app because it is not signed by a registered Apple developer. Open **System Settings › Privacy & Security**, scroll down, and choose **Open Anyway**.
3. Clear an arm's length on every side and mind the ceiling. The game shows you where to stand and how to tilt the camera, usually about two metres away, and starts when it sees you well.

<img src="docs/setup.jpg" width="720" alt="The set-up step: the camera picture with an outline of a cat to stand in, and the words: Open your arms wide">

You need a Mac with an Apple chip, macOS 14 or later, and a camera. The first start takes about 12 seconds, later ones about 4.

**No Mac?** There is a browser version for ordinary laptops, without a graphics card. It is not online yet, but you can [build it](#build-it-yourself) in a minute.

## Who you will meet

<table>
<tr valign="top">
<td align="center" width="25%"><img src="docs/plain.png" width="180" alt=""><br><b>Mole</b><br><sub>Hit him fast. The harder you hit, the more he is worth.</sub></td>
<td align="center" width="25%"><img src="docs/gold.png" width="180" alt=""><br><b>Golden mole</b><br><sub>Triple points, but he does not stay long.</sub></td>
<td align="center" width="25%"><img src="docs/helmet.png" width="180" alt=""><br><b>Helmet mole</b><br><sub>Only a hard hit gets through.</sub></td>
<td align="center" width="25%"><img src="docs/twin.png" width="180" alt=""><br><b>Twins</b><br><sub>Hit both at the same time for a big bonus.</sub></td>
</tr>
<tr valign="top">
<td align="center"><img src="docs/tough.png" width="180" alt=""><br><b>Tough mole</b><br><sub>He takes five quick punches.</sub></td>
<td align="center"><img src="docs/flyer.png" width="180" alt=""><br><b>Flying mole</b><br><sub>Get under him and jump. The higher, the better.</sub></td>
<td align="center"><img src="docs/bunny.png" width="180" alt=""><br><b>Bunny</b><br><sub>Do not hit the bunny.</sub></td>
<td align="center"><img src="docs/king.png" width="180" alt=""><br><b>Mole King</b><br><sub>The final fight. Dodge his attack, then hit him while he is dizzy.</sub></td>
</tr>
<tr valign="top">
<td align="center"><img src="docs/hammer.png" width="180" alt=""><br><b>Hammer</b><br><sub>Duck.</sub></td>
<td align="center"><img src="docs/barrel.png" width="180" alt=""><br><b>Barrels</b><br><sub>Jump. Later there are two, then three.</sub></td>
<td align="center"><img src="docs/smash.png" width="180" alt=""><br><b>Power smash</b><br><sub>Both hands up, then slam them down.</sub></td>
<td align="center"><img src="docs/row.png" width="180" alt=""><br><b>In a row</b><br><sub>Six hits double your points, twelve triple them.</sub></td>
</tr>
</table>

## How it works

An ordinary webcam sees a flat, blurry picture that is already old when it arrives. This is what happens between your fist and the mole, 28 times a second, in about 35 milliseconds:

| Step | What happens | Where |
|---|---|---|
| **See** | Two close-ups of you are cut from the newest camera picture | `camera.js` |
| **Understand** | [InstantHMR](https://huggingface.co/momolesang/InstantHMR) finds 70 points of your body in 3D, on the Mac's Neural Engine, in about 21 ms | `mac/tracker.swift` |
| **Predict** | A Kalman filter weighs four guesses about how you are moving, and draws the cat where you are *now*, not where you were | `filter.js` |
| **Judge** | Was that a punch, a jump, a duck, or just fidgeting? | `hits.js`, `moves.js` |
| **Draw** | 60 pictures a second | `view.js`, `cat.js` |

**The browser version** needs neither a Mac nor a graphics chip. There, [RTMPose](https://github.com/open-mmlab/mmpose/tree/main/projects/rtmpose) finds 26 points of your body in the flat picture on ordinary processor cores, and `web/camera.js` turns them into a body in space: arms have a known length, so what is missing in the picture must point at the camera. It measures the computer first and takes the smaller of two models when it is slow. Video never leaves the computer here either.

Three things turned out to be harder than they look:

**Did that hit?** A single camera is bad at depth, so asking whether the glove touches the mole in 3D feels unfair. The game judges what *you* see: if your glove covers the mole on the screen, it counts, provided the arm was really thrown. Its speed is measured from the shoulder, so swaying and stepping do not score.

**Is that a jump?** Standing up quickly looks much the same, and the 3D position wobbles by ten centimetres when a laptop looks up at you from close by. The place of your neck in the flat picture is steady to about one centimetre, so jumps are read from there. A 20 cm jump is reported as 17 to 19. The cat jumps more than three times as high as you do, so that he clears a barrel with room to spare. When one is close he takes off with your push, a moment before your feet leave the floor.

**Where did the player go?** Close to a laptop, a good duck takes you right out of the picture. The game assumes that you went down, not away, and keeps the cat crouching until you come back.

And one thing that is simply fun: **there is not a single picture or sound file in the game.** The fairground, the moles and the cat are painted in watercolour and ink by code when it starts, and the music and every *thwack* are synthesised while you play.

## Build it yourself

You need a Mac with an Apple chip, Xcode's command line tools and [uv](https://docs.astral.sh/uv).

```sh
body-tracker/setup.sh      # once: Python packages and the tracking model (96 MB)
mac/build.sh               # makes dist/Mole Smash.app and the disk image
```

The browser version is one folder for any web host, and runs in Chrome, Edge and Safari:

```sh
web/build.sh               # makes dist/web and dist/mole-smash-web.zip (33 MB, 20 MB zipped)
python3 web/serve.py       # shows it on http://localhost:8806
```

The host should send the two headers in `web/_headers`. On itch.io, upload the zip, choose "Click to launch in fullscreen" and tick "SharedArrayBuffer support". Without them browsers allow the tracker only one processor core, which is too little on a slow laptop.

To work on the game without building it, start the Python version of the tracker and open http://localhost:8802/mole-smash/ in Chrome. Reload to see your changes.

```sh
body-tracker/.venv/bin/python body-tracker/server.py
```

| Where | What |
|---|---|
| `main.js` | The rules: rounds, moles, hammer, barrels, king, score |
| `player.js`, `hits.js`, `moves.js` | Your body on the stage, and what counts as a hit, a duck, a jump or a slam |
| `view.js`, `cat.js`, `ink.js` | The fairground and the moles, the cat, and the watercolour tools they share |
| `setup.js` | Finds you a good place to stand before the first game |
| `guide.js`, `layout.js`, `sound.js` | The "How to play" page, the holes, all music and sounds |
| `mac/` | The Mac app: a window, a small local server, and the tracker on the Neural Engine |
| `body-tracker/` | The [body tracker](body-tracker), which also works by itself |
| `web/` | The browser version: its own tracker and the build |
| `demo/` | `make.sh` films a game with the simulated player and renders the animation above, with Blender |

**Testing without getting up:** `?fake` at the end of the address replaces you with a simulated player who is filmed by a pretend webcam and seen through the real tracker. `?fake#mix&blur=0.8&lag=2` gives him a blurry, late camera; `?fake#distance=1.35&height=1.15&pitch=26` puts a laptop right in front of him. `node hits.test.mjs`, `node moves.test.mjs` and `node setup.test.mjs` check the rules, `node web/camera.test.mjs` the tracker of the browser version. `node web/play.mjs` lets the simulated player play a burst of the browser version and prints how many moles he hit.

## Good to know

- Only tried on one Mac so far, a MacBook Air with an M4 chip and macOS 27. The browser version has not been tried on Windows or an Intel laptop yet.
- One player at a time.
- This is real exercise. Warm up a little, wear shoes with grip, and stop if something hurts.

## Licences

**The game** is free software under the [GNU General Public License](LICENSE), version 3 or later. Use it, change it, pass it on; if you publish your version, publish its source under the same terms. An [additional permission](LICENSE-EXCEPTION.txt) lets you combine it with the tracking model.

**The tracking model** is not part of that. It has [its own licence](body-tracker/models/LICENSE), and these weights are for **non-commercial use only**. That makes the finished app, which contains them, non-commercial too. The browser version does not contain them: RTMPose is under the [Apache License](web/licenses/RTMPose.txt).

The app also contains [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT) and the fonts Chewy and Barlow Condensed ([licences](FONTS-LICENSE.txt)).
