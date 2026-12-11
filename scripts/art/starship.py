"""Bake the modular orbital ferry interior. All coordinates are native pixel art."""
from hashlib import sha256
import json
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'public/assets/advanced'
INK, DARK, STEEL, EDGE = '#151d2b', '#243243', '#435670', '#7b92aa'
TEAL, AMBER = '#8eddd5', '#e9af68'
FONT = ImageFont.load_default(size=9)


def bevel(d, x, y, w, h, fill, rim=STEEL, cut=4):
    pts = [(x+cut,y),(x+w-cut,y),(x+w,y+cut),(x+w,y+h-cut),
           (x+w-cut,y+h),(x+cut,y+h),(x,y+h-cut),(x,y+cut)]
    d.polygon(pts, fill=fill, outline=rim)
    d.line(pts[:3], fill=rim)


def freighter(d, x, y, k):
    def plate(points, color):
        d.polygon([(x+dx*k,y+dy*k) for dx,dy in points], fill=color)
    plate([(-12,10),(9,9),(9,15),(-4,14)], '#75a9b5')
    plate([(-5,12),(9,11),(9,13)], '#c5d9d3')
    plate([(4,8),(25,7),(30,2),(57,2),(61,7),(78,8),(94,14),(82,17),(25,17),(17,14),(4,14)], '#333544')
    plate([(6,9),(29,8),(33,4),(53,4),(60,9),(79,10),(88,13),(30,12)], '#70717f')
    for off in (21,35,49):
        plate([(off,13),(off+10,13),(off+8,18),(off,18)], '#4b4c5d')
    for off in (63,67,71):
        d.point((x+off*k,y+9*k), fill='#e8cc9e')


def orbit():
    # Keep the existing nebula and ringed planet above the planetary terrain.
    im = Image.open(ART/'space-sky.webp').convert('RGB').crop((0,0,1024,325))
    im = im.resize((768,432), Image.Resampling.BICUBIC)
    d = ImageDraw.Draw(im)
    freighter(d, 270, 166, 1)
    freighter(d, 536, 216, 1)
    return im


def hull():
    w, h, bay = 768, 216, 192
    im = Image.new('RGBA',(w,h))
    d = ImageDraw.Draw(im)
    for x in range(0,w,bay):
        # The windows are actual holes. Orbit, glass and avionics scroll separately.
        d.rectangle((x,0,x+bay-1,19),fill=DARK)
        d.rectangle((x,145,x+bay-1,h),fill=DARK)
        for y, col in [(0,EDGE),(3,STEEL),(12,INK),(17,EDGE),(145,EDGE),(150,INK),(153,STEEL)]:
            d.line((x,y,x+bay-1,y), fill=col)
        bevel(d,x+2,1,39,9,'#354658','#576a7a',2)
        for j in range(7):
            d.line((x+7+j*4,4,x+5+j*4,7),fill=INK)
        d.line((x+120,6,x+166,6),fill='#66798b')
        d.line((x+122,7,x+164,7),fill='#a6babf')
        d.polygon([(x,7),(x+34,7),(x+17,30),(x+12,110),(x+31,145),
                   (x+3,151),(x,143)], fill=STEEL)
        d.polygon([(x+bay-30,15),(x+bay-1,6),(x+bay-1,151),(x+bay-27,144),
                   (x+bay-12,122),(x+bay-10,32)], fill=DARK)
        d.line([(x+35,17),(x+19,33),(x+14,115),(x+33,143),(x+bay-31,143),
                (x+bay-15,121),(x+bay-13,34),(x+bay-30,18)],fill=EDGE,width=2)
        d.line((x+36,21,x+84,21),fill=TEAL,width=2)
        bevel(d,x+2,39,7,49,DARK,'#6a7e90',2)
        for y in range(49,81,5):
            d.line((x+4,y,x+7,y-1),fill='#8495a0' if y<65 else STEEL)
        d.rectangle((x+2,122,x+10,128),fill=INK)
        d.line((x+4,124,x+8,124),fill=AMBER)
        d.line((x+1,137,x+7,144),fill='#6f8494')
        for a,b in [(49,55),(69,71)]:
            d.polygon([(x+a,27),(x+b,27),(x+b-20,89),(x+a-20,89)],fill=(145,205,221,24))
        for n in range(3):
            px=x+8+60*n
            bevel(d,px,158,55,49,'#314050',EDGE)
            if n==1:
                bevel(d,px+5,163,43,32,INK)
                for j in range(5):
                    d.line((px+10,169+4*j,px+42,169+4*j),fill=STEEL)
            else:
                d.line([(px+5,164),(px+24,164),(px+28,168),(px+48,168)],fill='#61758a')
                d.line((px+7,200,px+23,200),fill=AMBER if n==2 else TEAL)
                for j in (0,1,2):
                    d.line((px+32+4*j,192,px+34+4*j,190),fill='#778597')
        d.text((x+89,1), f'E {x//bay+1:02}', font=FONT, fill='#a1b0bb',stroke_width=0)
        for y in (22,111,135):
            d.rectangle((x+3,y,x+5,y+2),fill='#99aabc')
    # Subtle paint wear and shading on opaque metal; keep glazing transparent.
    rng=Random(81)
    pixels=im.load()
    for y in range(h):
        for x in range(w):
            r,g,b,a=pixels[x,y]
            if a==255:
                light=round(4*(1-y/h))+rng.choice((-4,-2,0,0,0,2,4))
                pixels[x,y]=(r+light,g+light,b+light,a)
    return im


def consoles():
    im = Image.new('RGBA',(768,160))
    d = ImageDraw.Draw(im)
    for i,x in enumerate((16,132,275,408,544,681)):
        y=105+(i%3)*7
        # The raised screen and keyboard share a pedestal anchored below the deck line.
        d.polygon([(x+4,y+12),(x+42,y+12),(x+35,y+27),(x+29,159),(x+13,159),
                   (x+13,y+29)],fill=DARK,outline=INK)
        d.line((x+16,y+25,x+16,158), fill=STEEL,width=2)
        bevel(d,x+6,y-16,38,25,INK,EDGE)
        d.rectangle((x+10,y-12,x+39,y+4), fill='#24444e')
        d.line([(x+11,y),(x+15,y),(x+18,y-5),(x+22,y+1),(x+27,y-7),(x+33,y-7)],fill=TEAL)
        d.line((x+11,y-9,x+19,y-9),fill='#7fadb0')
        bevel(d,x,y+9,47,10,STEEL,EDGE,2)
        for k in range(8):
            d.line((x+5+4*k,y+13,x+6+4*k,y+13), fill=AMBER if k==6 else '#a7bacc')
    return im


def deck(height):
    im = Image.new('RGB',(256,height),INK)
    d = ImageDraw.Draw(im)
    for x in range(0,256,64):
        d.rectangle((x,0,x+63,5),fill='#acb6b5')
        d.line((x,2,x+61,2),fill='#d5ccab')
        d.rectangle((x+1,6,x+62,11),fill=STEEL)
        for i in (0,1,2):
            d.line((x+5+i*6,7,x+2+i*6,10), fill=AMBER,width=2)
        bevel(d,x+1,13,60,height-16,DARK,STEEL,3)
        if height>40:
            for j in range(5):
                d.line((x+10,31+j*4,x+36,31+j*4),fill=INK,width=2)
            d.line([(x+41,25),(x+52,25),(x+56,31),(x+56,58)],fill=STEEL)
        d.line((x+45,17,x+54,17),fill=TEAL)
    return im


def cargo():
    im = Image.new('RGBA',(52,48))
    d = ImageDraw.Draw(im)
    bevel(d,3,11,45,34,DARK,EDGE)
    bevel(d,7,14,37,26,STEEL,'#a6abb0',2)
    d.polygon([(8,17),(13,17),(41,36),(38,39)], fill=DARK)
    d.rectangle((11,23,22,32),fill=INK)
    d.line((13,25,19,25),fill=AMBER)
    for x in (4,40):
        d.rectangle((x,9,x+5,43),fill='#64727b',outline=INK)
    return im


if __name__ == '__main__':
    catalog = ROOT/'src/game/advanced/assets.json'
    records = json.loads(catalog.read_text())
    for name,im in {'orbit':orbit(),'hull':hull(),'consoles':consoles(),'deck':deck(80),
                    'catwalk':deck(31),'cargo':cargo()}.items():
        path = ART/f'starship-{name}.webp'
        im.save(path,lossless=True,method=6)
        records[path.stem] = dict(file=path.name,hash=sha256(path.read_bytes()).hexdigest(),
                                  height=im.height,width=im.width,view='side')
    catalog.write_text(json.dumps(records,indent=2,sort_keys=True)+'\n')
