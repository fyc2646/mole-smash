"""join.py <render folder> <out folder> <width>: adds the enlarged laptop screen."""
import sys, glob, os, json, numpy as np
from PIL import Image, ImageDraw, ImageFilter
src,out,W=sys.argv[1],sys.argv[2],int(sys.argv[3]); os.makedirs(out,exist_ok=True); d=np.load('clip.npz'); t0=json.load(open('game.json'))['log'][0][0]; shots=np.array(sorted(int(os.path.basename(f)[:-4]) for f in glob.glob('f/*.jpg'))); H=W*5//8; Z=2
LATE=100      # ms: filming halves the game's speed, and the cat follows later than in real play: 50 ms for most moves, 160 for a jump
iw=int(W*0.445); ih=iw*5//8; x=int(W*0.975)-iw; y=int(W*0.025); C=[(a*W,b*H) for a,b in json.load(open('corners.json'))]; bl,br,tr,tl=C
def layer(draw): m=Image.new('L',(W*Z,H*Z),0); draw(ImageDraw.Draw(m)); return m.resize((W,H),Image.LANCZOS)
box=lambda g:[(x-g)*Z,(y-g)*Z,(x+iw+g)*Z,(y+ih+g)*Z]; r=W*0.012
cone=layer(lambda q:q.polygon([(a*Z,b*Z) for a,b in ((x+r,y+ih),(x+iw-r,y+ih),tr,tl)],fill=120)); edge=layer(lambda q:[q.line([a[0]*Z,a[1]*Z,b[0]*Z,b[1]*Z],fill=170,width=3) for a,b in (((x+r/2,y+ih),tl),((x+iw-r/2,y+ih),tr))])
shade=layer(lambda q:q.rounded_rectangle(box(4),r*Z,fill=110)).filter(ImageFilter.GaussianBlur(W*0.01)); rim=layer(lambda q:q.rounded_rectangle(box(W*0.004),(r+W*0.004)*Z,fill=255)); face=layer(lambda q:q.rounded_rectangle(box(0),r*Z,fill=255))
for f in sorted(glob.glob(src+'/*.png')):
    i=int(os.path.basename(f)[:4]); a=Image.open(f).convert('RGB').resize((W,H),Image.LANCZOS); g=Image.open('f/%d.jpg'%shots[np.argmin(abs(shots-t0-d['T'][i]*1000-LATE))]).convert('RGB').resize((iw,ih),Image.LANCZOS); full=Image.new('RGB',(W,H)); full.paste(g,(x,y))
    a.paste((40,45,55),(0,0),shade); a.paste((255,255,255),(0,0),cone); a.paste((255,255,255),(0,0),edge); a.paste((255,255,255),(0,0),rim); a.paste(full,(0,0),face); a.save(f'{out}/{i:04d}.png')
