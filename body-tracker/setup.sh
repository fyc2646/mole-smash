#!/bin/zsh
# One-time setup of the body tracker: Python packages into .venv, the two model files from Hugging Face (96 MB, non-commercial licence, see models/LICENSE).
set -e; cd "${0:a:h}"
uv venv --python 3.12 .venv --allow-existing
VIRTUAL_ENV=$PWD/.venv uv pip install onnxruntime==1.32.0 numpy aiohttp onnx
for f in instanthmr-medium-fit2.onnx mhr-body.onnx; do
  [ -f models/$f ] || { curl -fL --progress-bar https://huggingface.co/momolesang/InstantHMR/resolve/main/$f -o models/$f.part && mv models/$f.part models/$f; }
done
.venv/bin/python prepare.py
