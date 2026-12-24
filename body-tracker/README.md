# Body tracker

Real-time 3D tracking of a whole body and both hands from an ordinary webcam, on a Mac with an Apple chip. Mole Smash started on it, and it works by itself too. The game in the browser has a lighter tracker of its own, in `web/`.

    ./setup.sh                          # once; needs uv (https://docs.astral.sh/uv)
    .venv/bin/python server.py          # then open http://localhost:8802 in Chrome

- `server.py` runs [InstantHMR](https://huggingface.co/momolesang/InstantHMR) on the Neural Engine. `camera.js` feeds it the newest camera frame, `filter.js` smooths the answer and predicts it to the present, `app.js` and `body.js` draw it.
- `prepare.py` turns the downloaded network into the one the tracker uses: smaller, with the same results.
- `?fake` replaces the camera with a rendered person doing known movements, for measuring accuracy. `node filter.test.mjs` checks the filter.
- Games built on it are listed in `GAMES` in `server.py`.

The code is under the [GPL](../LICENSE), like the rest of Mole Smash. The model weights are not: they have [their own licence](models/LICENSE) and are for **non-commercial use only**.
