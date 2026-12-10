"""Bake PlayMint's timber district. Each scenery plane, surface and actor is indexed separately."""
from hashlib import sha256
import json
import numpy as np
from math import cos, sin, tau
from pathlib import Path
from random import Random

from PIL import Image, ImageColor, ImageDraw
from landscapes import noise, ridge

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'public/assets/advanced'
W = 768


def sky():
    im = Image.new('RGB', (1024, 576))
    d = ImageDraw.Draw(im)
    keys = [(0,(53,65,112)), (.32,(138,126,160)), (.59,(245,175,148)), (.76,(255,218,170)), (1,(166,151,154))]
    for (a,start),(b,end) in zip(keys, keys[1:]):
        for y in range(round(576*a),round(576*b)):
            t=(y/576-a)/(b-a)
            d.line((0,y,1024,y),tuple(round(s+(v-s)*t) for s,v in zip(start,end)))
    y,x=np.mgrid[0:576,0:1024]
    haze=noise(1024,576,54)-.45
    veil=np.clip((haze+.12)*3,0,1)*np.exp(-((y-214)/98)**2)
    glow=np.exp(-(((x-567)/116)**2+((y-228)/70)**2))
    sky_pixels=np.asarray(im).astype(float)+veil[:,:,None]*[17,10,9]+glow[:,:,None]*[25,15,7]
    im=Image.fromarray(np.uint8(np.clip(sky_pixels,0,255)))
    d=ImageDraw.Draw(im)
    d.ellipse((535,196,600,261), fill='#ffddb0')
    rng=Random(43)
    for _ in range(32):
        x,y=rng.randrange(1024),rng.randrange(95,348)
        width=rng.randrange(9,65)
        d.line((x,y,x+width,y),fill=('#cfabad' if y<200 else '#f7c3ac'),width=rng.choice([1,1,2]))
    ridge(d,rng,367,41,'#a49aaf','#b7a9b5')
    ridge(d,rng,412,49,'#827f9c','#968ea5')
    ridge(d,rng,467,44,'#606b83','#76819a')
    return im


def roof(d,x,y,w,h,near=True):
    # Concave tiled eaves with rolled ridge ends, ribs, and a sliver of reflected sunset.
    ink,base,lit=('#273043','#475369','#79808a') if near else ('#51556b','#696c80','#8b8b98')
    points=[(x-4,y-4),(x+w*.15,y-3-h*.2),(x+w*.28,y-h),(x+w*.72,y-h),
            (x+w*.85,y-3-h*.2),(x+w+4,y-4),(x+w,y+2),(x,y+2)]
    d.polygon(points,fill=base,outline=ink)
    for i in range(2,w-1,5):
        d.line((x+w*.28+i*.44,y-h+1,x+i,y-1),fill=lit)
    d.line([(x-3,y-3),(x+8,y),(x+w-8,y),(x+w+3,y-3)],fill=ink,width=3)
    d.line((x+w*.28-2,y-h-1,x+w*.72+2,y-h-1),fill=lit,width=2)


def windows(d,x,y,w,h,rng,far=False):
    for dx in range(0,w-6,10):
        d.rectangle((x+dx,y,x+dx+7,y+h),fill=rng.choice(('#c59578','#a38277','#dbad84') if far else ('#f4cb93','#c69876','#b47e62','#dfac7b')))
        d.line((x+dx+3,y,x+dx+3,y+h),fill='#795c59')
        d.line((x+dx,y+h//2,x+dx+7,y+h//2),fill='#80605c')


def house(d,x,y,w,h,rng,near):
    d.rectangle((x,y-h,x+w,y),fill=('#735950' if near else '#83747a'))
    d.rectangle((x+2,y-h+3,x+w-2,y-2),fill=('#af8773' if near else '#a08a86'))
    windows(d,x+6,y-h+5,w-7,max(5,h//3),rng,not near)
    for dx in range(2,w,12):
        d.rectangle((x+dx,y-h+2,x+dx+1,y), fill=('#624b4c' if near else '#7e6a71'))
    roof(d,x,y-h,w,max(9,w//4),near)
    if near:
        # Projecting shop awning, timber screens and short indigo noren.
        for dx in range(3,w-3,4):
            d.line((x+dx,y-14,x+dx,y-1),fill='#574448')
        roof(d,x,y-14,w,6)
        for dx in range(6,min(w-6,33),8):
            d.rectangle((x+dx,y-12,x+dx+6,y-5),fill='#414d67')
            d.line((x+dx+3,y-10,x+dx+3,y-8),fill='#e8be90')
        lantern(d,x+w-9,y-14)


def lantern(d,x,y):
    d.line((x,y-3,x,y+1),fill='#574047')
    d.ellipse((x-3,y+1,x+3,y+9),fill='#b95143',outline='#673d40')
    d.line((x-1,y+3,x-1,y+7),fill='#ffd697')
    d.line((x-2,y+5,x+2,y+5), fill='#e89668')
    d.line((x,y+10,x,y+12),fill='#edb77b')


def pagoda(d,x,y):
    for level,w in enumerate((55,44,32,20)):
        base=y-level*16
        d.rectangle((x-w//4,base-12,x+w//4,base),fill='#7c6068')
        for dx in range(-w//4+2,w//4,5):
            d.line((x+dx,base-11,x+dx,base-4),fill='#daa084')
        roof(d,x-w//2,base-11,w,9,False)
    d.line((x,y-69,x,y-81),fill='#535268',width=2)
    for dy in (71,74,77):d.line((x-2,y-dy,x+2,y-dy),fill='#535268')


def cherry_tree(d,x,y,seed):
    rng=Random(seed)
    bark='#554451'
    limbs=[(x,y,x+2,y-23),(x+2,y-22,x-9,y-38),(x-9,y-38,x-17,y-43),
           (x+2,y-21,x+13,y-35),(x+13,y-35,x+17,y-44),(x-4,y-31,x+1,y-47)]
    for x1,y1,x2,y2 in limbs:
        d.line((x1,y1,x2,y2),fill=bark,width=3)
    for dx,dy in [(-18,-45),(-7,-41),(0,-51),(11,-46),(19,-50)]:
        for _ in range(12):
            cx=x+dx+rng.randrange(-7,8);cy=y+dy+rng.randrange(-3,6)
            d.ellipse((cx-5,cy-3,cx+5,cy+3),fill=rng.choice(('#a67483','#b77e88','#c59098')))
            d.line((cx-3,cy-2,cx,cy-3),fill=rng.choice(('#e0acaa','#ebbbad')))
    for _ in range(14):
        px=x+rng.randrange(-27,28);py=y+rng.randrange(-30,-9)
        d.point((px,py),fill='#d6979c')


def street(near):
    h=200 if near else 248
    im=Image.new('RGBA',(W,h))
    d=ImageDraw.Draw(im)
    rng=Random(80 if near else 12)
    start=h-6 if near else h-14
    x=0
    while x<W:
        w=rng.randrange(44,76) if near else rng.randrange(26,53)
        height=rng.randrange(36,59) if near else rng.randrange(36,77)
        house(d,x,start,w,height,rng,near)
        x+=w+rng.randrange(2,7)
    if not near:
        for x,y in [(64,h-62),(285,h-70),(533,h-98)]:
            pagoda(d,x,y)
    else:
        for x in (152,470,718):
            cherry_tree(d,x,start,x)
        for x in (94,399,653):
            top=start-78
            for post in (x-17,x+17):
                d.rectangle((post-2,top+5,post+2,start), fill='#994b43')
                d.line((post-2,top+9,post-2,start-2),fill='#c47155')
            d.rectangle((x-24,top+12,x+24,top+16),fill='#9f4f43')
            d.polygon([(x-31,top-5),(x-22,top-2),(x,top),(x+22,top-2),(x+31,top-5),
                       (x+28,top+2),(x+19,top+5),(x-19,top+5),(x-28,top+2)],fill='#323444')
            d.line((x-24,top+5,x+24,top+5),fill='#d28160',width=2)
    d.rectangle((0,start+1,W,h),fill='#585163' if near else '#727080')
    return im


def ledge():
    im=Image.new('RGBA',(128,32))
    d=ImageDraw.Draw(im)
    d.rectangle((0,0,127,23),fill='#2b3447')
    for x in range(0,128,8):
        d.polygon([(x,0),(x+6,0),(x+7,10),(x,12)], fill='#4a5967')
        d.line((x+1,1,x+1,9),fill='#94a0a1',width=2)
        d.ellipse((x,8,x+6,14),fill='#526676',outline='#304252')
        d.point((x+2,10),fill='#c1b6a2')
    d.rectangle((0,15,127,19),fill='#bd885f')
    d.line((0,20,127,20),fill='#e3b585')
    for x in range(0,128,16):
        d.polygon([(x,21),(x+10,21),(x+3,28),(x,28)],fill='#764f4c')
    return im


def floor_tile():
    im=Image.new('RGB',(128,64),'#534e54')
    d=ImageDraw.Draw(im);rng=Random(23)
    for row in range(5):
        y=row*14+4
        for x in range(-32 if row%2 else 0,128,32):
            d.rounded_rectangle((x+1,y,x+30,y+11),radius=2,fill=rng.choice(['#786d67','#8c796b','#766e6c','#84776c']))
            d.line((x+4,y+1,x+26,y+1),fill='#a8957d')
            d.line((x+2,y+10,x+28,y+10),fill='#605960')
    d.rectangle((0,0,127,4),fill='#c8ad8c')
    return im


def court():
    size=512
    im=Image.new('RGB',(size,size),'#615d65');d=ImageDraw.Draw(im);rng=Random(309)
    for y in range(0,size,16):
        for x in range(-16 if y%32 else 0,size,32):
            d.rectangle((x+1,y+1,x+31,y+15),fill=rng.choice(['#827b7a','#857d79','#88817c','#807a79']))
            d.line((x+3,y+1,x+28,y+1),fill='#999089')
    for inset in (28,34):
        d.rectangle((inset,inset,size-inset-1,size-inset-1),outline='#a59887',width=2)
    # A flush six-petal inlay. All raised objects are separate collision sprites.
    for cx,cy,r in [(256,256,42),(79,79,15),(433,79,15),(433,433,15),(79,433,15)]:
        for i in range(6):
            a=i*tau/6
            petal=[(cx+cos(a+offset)*r*k,cy+sin(a+offset)*r*k) for offset,k in [(0,.12),(-.38,.68),(-.18,1),(0,.91),(.18,1),(.38,.68)]]
            d.polygon(petal,outline='#b1a08d')
        d.ellipse((cx-3,cy-3,cx+3,cy+3),fill='#ae9380')
    return im


def cover():
    im=Image.new('RGBA',(64,64));d=ImageDraw.Draw(im)
    # Hipped slate roof of a low market kiosk seen from directly above.
    d.rounded_rectangle((3,4,61,61),radius=3,fill='#483c41',outline='#2e303c',width=2)
    for a in range(4,29):
        d.rectangle((a,a,63-a,63-a),outline=['#535e6c','#566575','#677789','#485666'][a%4])
    for x,y in [(5,5),(58,5),(5,58),(58,58)]:
        d.line((x,y,31,31),fill='#b3a28f',width=2)
        d.ellipse((x-2,y-2,x+2,y+2),fill='#bb8066',outline='#594851')
    d.rectangle((26,27,37,35),fill='#a39889',outline='#4c5462')
    return im


def street_lantern():
    im=Image.new('RGBA',(48,56));d=ImageDraw.Draw(im)
    d.rectangle((19,27,28,48),fill='#6f747b',outline='#49535e')
    d.rectangle((16,47,31,51),fill='#909094')
    d.rectangle((12,51,35,54),fill='#635f66')
    d.rectangle((14,17,33,30),fill='#686872',outline='#414958')
    d.rectangle((17,20,30,27),fill='#f2be88')
    d.line((23,18,23,29),fill='#534c54',width=2)
    roof(d,11,17,26,8)
    d.ellipse((21,4,26,10),fill='#899397',outline='#535b66')
    return im


def rival(view):
    im=Image.open(ART/f'ninja-{view}.png').convert('RGBA')
    colors={ImageColor.getrgb(k): ImageColor.getrgb(v) for k,v in {
        '#283049':'#573449','#43516c':'#99564d','#8290a1':'#d6a27c','#ad3e51':'#e1ac58','#fd8162':'#ffe19d'}.items()}
    pixels=np.array(im)
    original=pixels[:,:,:3].copy()
    for old,new in colors.items():
        pixels[:,:,:3][(original==old).all(axis=2)]=new
    return Image.fromarray(pixels)


if __name__=='__main__':
    files={'japan-sky':sky(),'japan-mid':street(False),'japan-near':street(True),'japan-ledge':ledge(),
           'japan-floor':floor_tile(),'japan-obstacle':street_lantern(),'japan-arena':court(),'japan-cover':cover(),
           'ninja-rival-side':rival('side'),'ninja-rival-top':rival('top')}
    catalog=ROOT/'src/game/advanced/assets.json'
    records=json.loads(catalog.read_text())
    for name,im in files.items():
        path=ART/(name+'.webp')
        im.save(path,lossless=True,method=6)
        top=name in ('japan-arena','japan-cover','ninja-rival-top')
        records[name]=dict(file=path.name,hash=sha256(path.read_bytes()).hexdigest(),height=im.height,width=im.width,
                           view='top' if top else 'side')
    catalog.write_text(json.dumps(records,indent=2,sort_keys=True)+'\n')
