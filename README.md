<div align="center">

<img src="docs/icon.png" width="120" alt="The cat boxer">

# Mole Smash

**You are the cat. Your webcam is the controller.**

A three-minute boxing workout for the Mac, disguised as a fairground game.<br>
Nothing to hold, nothing to wear. Stand up and throw a punch.

[**Download for Mac**](../../releases/latest) &nbsp;·&nbsp; [Who you will meet](#who-you-will-meet) &nbsp;·&nbsp; [How it works](#how-it-works) &nbsp;·&nbsp; [Build it](#build-it-yourself)

<img src="docs/play.gif" width="720" alt="A player in front of a webcam punches, slams, ducks and jumps, and the cat does the same">

<sub>Real gameplay with a simulated player. The picture in the corner is what the camera sees, enlarged here.</sub>

</div>

## The idea

Three bursts of 45 seconds, 15 seconds of rest in between, then the Mole King. Speed is everything: points grow with the **square** of how fast your fist moves, and with the square of how high you jump. Half-hearted taps are worth almost nothing. By the third burst you will know what your shoulders are made of.

- **Your whole body plays.** Punch, duck, jump, and slam both fists down when the meter is full.
- **It is fast.** Your body is read 28 times a second, within about 35 milliseconds of each camera picture arriving.
- **It is private.** Everything runs on your Mac, even without internet. No video is stored or sent anywhere.

## Play

1. [Download the disk image](../../releases/latest) (70 MB), open it, and drag Mole Smash to Applications.
2. The first time, macOS stops the app because it is not signed by a registered Apple developer. Open **System Settings › Privacy & Security**, scroll down, and choose **Open Anyway**.
3. Clear an arm's length on every side, mind the ceiling, and stand where the camera sees you, ideally down to your knees.

You need a Mac with an Apple chip, macOS 14 or later, and a camera. The first start takes about 12 seconds, later ones about 4.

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

An ordinary webcam sees a flat, blurry picture that is already old when it arrives. This is what happens between your fist and the mole:

| Step | What happens | Where |
|---|---|---|
| **See** | Two close-ups of you are cut from the newest camera picture | `camera.js` |
| **Understand** | [InstantHMR](https://huggingface.co/momolesang/InstantHMR) finds 70 points of your body in 3D, on the Mac's Neural Engine, in about 21 ms | `mac/tracker.swift` |
| **Predict** | A Kalman filter weighs four guesses about how you are moving, and draws the cat where you are *now*, not where you were | `filter.js` |
| **Judge** | Was that a punch, a jump, a duck, or just fidgeting? | `hits.js`, `moves.js` |
| **Draw** | 60 pictures a second | `view.js`, `cat.js` |

Three things turned out to be harder than they look:

**Did that hit?** A single camera is bad at depth, so asking whether the glove touches the mole in 3D feels unfair. The game judges what *you* see: if your glove covers the mole on the screen, it counts, provided the arm was really thrown. Its speed is measured from the shoulder, so swaying and stepping do not score.

**Is that a jump?** Standing up quickly looks much the same, and the 3D position wobbles by ten centimetres when a laptop looks up at you from close by. The place of your neck in the flat picture is steady to about one centimetre, so jumps are read from there. A 20 cm jump is reported as 17 to 19.

**Where did the player go?** Close to a laptop, a good duck takes you right out of the picture. The game assumes that you went down, not away, and keeps the cat crouching until you come back.

And one thing that is simply fun: **there is not a single picture or sound file in the game.** The fairground, the moles and the cat are painted in watercolour and ink by code when it starts, and the music and every *thwack* are synthesised while you play.

## Build it yourself

You need a Mac with an Apple chip, Xcode's command line tools and [uv](https://docs.astral.sh/uv).

```sh
body-tracker/setup.sh      # once: Python packages and the tracking model (96 MB)
mac/build.sh               # makes dist/Mole Smash.app and the disk image
```

To work on the game without building it, start the Python version of the tracker and open http://localhost:8802/mole-smash/ in Chrome. Reload to see your changes.

```sh
body-tracker/.venv/bin/python body-tracker/server.py
```

| Where | What |
|---|---|
| `main.js` | The rules: rounds, moles, hammer, barrels, king, score |
| `player.js`, `hits.js`, `moves.js` | Your body on the stage, and what counts as a hit, a duck, a jump or a slam |
| `view.js`, `cat.js`, `ink.js` | The fairground and the moles, the cat, and the watercolour tools they share |
| `guide.js`, `layout.js`, `sound.js` | The "How to play" page, the holes, all music and sounds |
| `mac/` | The Mac app: a window, a small local server, and the tracker on the Neural Engine |
| `body-tracker/` | The [body tracker](body-tracker), which also works by itself |

**Testing without getting up:** `?fake` at the end of the address replaces you with a simulated player who is filmed by a pretend webcam and seen through the real tracker. `?fake#mix&blur=0.8&lag=2` gives him a blurry, late camera; `?fake#distance=1.35&height=1.15&pitch=26` puts a laptop right in front of him. `node hits.test.mjs` and `node moves.test.mjs` check the rules.

## Good to know

- Only tried on one Mac so far, a MacBook Air with an M4 chip and macOS 27.
- One player at a time.
- Three minutes of this is real exercise. Wear shoes with grip.

## Licences

**The game** is free software under the [GNU General Public License](LICENSE), version 3 or later. Use it, change it, pass it on; if you publish your version, publish its source under the same terms. An [additional permission](LICENSE-EXCEPTION.txt) lets you combine it with the tracking model.

**The tracking model** is not part of that. It has [its own licence](body-tracker/models/LICENSE), and these weights are for **non-commercial use only**. That makes the finished app, which contains them, non-commercial too.

The app also contains [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT) and the fonts Chewy and Barlow Condensed ([licences](FONTS-LICENSE.txt)).
