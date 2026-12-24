#!/bin/bash
# gif.sh <width> <colours> <output>: fades the end into the beginning, then one shared palette
set -e; rm -rf loop; mkdir loop
"${PY:-python3}" - "$1" <<'P'
import sys, glob, os
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
W=int(sys.argv[1]); f=sorted(glob.glob('joined/*.png')); N,K=len(f),7; assert N==216,N
def one(i):
    a=Image.open(f[i+K]);
    if i+K>=N-K: a=Image.blend(a,Image.open(f[i+K-(N-K)]),(i+K-(N-K)+1)/(K+1))
    a.resize((W,W*5//8),Image.LANCZOS).save(f'loop/{i:04d}.png')
with ThreadPoolExecutor(6) as p: list(p.map(one,range(N-K)))
P
ffmpeg -v error -y -framerate 20 -i loop/%04d.png -filter_complex "split[a][b];[a]palettegen=max_colors=$2:stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" -loop 0 "$3"
ffprobe -v error -show_entries stream=width,height,avg_frame_rate,duration -of csv=p=0 "$3"; ls -la "$3" | awk '{printf "%.1f MB\n", $5/1e6}'
