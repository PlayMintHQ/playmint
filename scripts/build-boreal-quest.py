"""Compose the Boreal Pass from the pinned PlayMint winter and animated actor packs."""
import base64
import hashlib
import io
import json
import math
import random
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/assets/themes/quest-looks'
REV = '859b42a34d4cccf740a597bc82fc943f797747c8'
SIZE = (1120, 560)
LANCZOS = Image.Resampling.LANCZOS


def bundle(path):
    data = subprocess.check_output(['git', 'show', REV + ':public/assets/' + path], cwd=ROOT)
    return json.loads(data)


def decode(encoded, digest):
    data = base64.b64decode(encoded)
    assert hashlib.sha256(data).hexdigest() == digest
    return Image.open(io.BytesIO(data)).convert('RGBA')


def mix(a, b, t):
    return tuple(round(x + (y-x)*t) for x, y in zip(a, b))


def sky():
    w, h = SIZE
    rng = random.Random(317)
    image = Image.new('RGB', SIZE)
    draw = ImageDraw.Draw(image)
    stops = [(0, (12, 19, 51)), (155, (22, 57, 91)), (273, (86, 124, 149)),
             (354, (227, 181, 169)), (h, (93, 132, 156))]
    for (lo, a), (hi, b) in zip(stops, stops[1:]):
        for y in range(lo, hi):
            draw.line((0, y, w, y), fill=mix(a, b, (y-lo)/(hi-lo)))
    for _ in range(260):
        x, y = rng.randrange(w), rng.randrange(240)
        value = rng.randrange(96, 220)
        draw.point((x, y), fill=(value, value, min(255, value+24)))
    # Draw two transparent curtains. The folded edge is sharpest below each ray.
    for phase, base, color, strength in [(1.4, 117, (196, 146, 242), .40), (0, 147, (120, 255, 215), .84)]:
        veil = Image.new('RGB', SIZE, color)
        mask = Image.new('L', SIZE)
        pix = mask.load()
        for x in range(w):
            angle = x/w*math.tau
            foot = round(base + 45*math.sin(angle*1.45+phase) + 22*math.sin(angle*2.7+.3+phase))
            length = round(65 + 22*math.sin(angle*3.1+phase))
            weight = strength * (.62 + .38*math.sin(angle*1.15+1)**2)
            rays = .78 + .22*(math.sin(x*.27+3*math.sin(x*.023))**4)
            for dy in range(-length, 10):
                y = foot+dy
                if y < 0:
                    continue
                fade = ((1+dy/length)**2.4 if dy < 0 else math.exp(-dy*.35))
                pix[x,y] = round(210*weight*rays*fade)
        image = Image.composite(veil, image, mask.filter(ImageFilter.GaussianBlur(1.3)))
    draw = ImageDraw.Draw(image)
    for peaks, base, colors in [
        ([(-90,292),(48,250),(165,295),(285,201),(386,286),(530,216),(648,273),(750,184),(911,266),(1036,217),(1180,290)], 451,
         ['#70889e','#acc0c6','#cfd6cc','#8c9daa']),
        ([(-60,359),(115,299),(198,329),(341,234),(472,335),(586,287),(698,335),(843,245),(965,315),(1068,273),(1180,322)], 470,
         ['#486b83','#849bac','#c7d7da','#678397'])]:
        draw.polygon([*peaks,(w+60,base),(-100,base)],fill=colors[0])
        for i in range(1,len(peaks)-1,2):
            x,y = peaks[i]
            lx,ly = peaks[i-1]
            rx,ry = peaks[i+1]
            ridge=[(x,y),(x-12,y+27),(x+3,y+42),(x-24,y+64),(x-30,base)]
            draw.polygon([*ridge,(lx,base),(lx,ly)],fill=colors[1])
            draw.polygon([(x,y),(x-12,y+27),(x-3,y+32),(x-23,y+40),(x-18,y+28),
                          (x-42,y+39), (round(x+(lx-x)*.47),round(y+(ly-y)*.47))],fill=colors[2])
            draw.polygon([(x,y),(x+20,y+33),(x+34,y+40),(x+48,y+58),(rx,ry)],fill=colors[3])
    # A lit watchtower gives the ridge a readable landmark while the camera pans.
    for x, ground, tower_height in [(656,339,42),(685,338,62),(724,340,35)]:
        top = ground-tower_height
        draw.polygon([(x-8,ground),(x-7,top),(x+8,top),(x+10,ground)],fill='#324f66')
        draw.polygon([(x+3,top),(x+8,top),(x+10,ground),(x+3,ground)],fill='#26465c')
        draw.polygon([(x-11,top),(x,top-18),(x+11,top)],fill='#365066')
        draw.line([(x-11,top),(x,top-18),(x+2,top-14)],fill='#cad3d6',width=2)
        draw.rectangle((x-3,top+6,x,top+12),fill='#f2be86')
        draw.line([(x,top-18),(x,top-28),(x+10,top-24),(x,top-22)],fill='#974f58')
    draw.polygon([(649,328),(734,322),(744,344),(633,349)],fill='#526d7f')
    draw.line((649,328,734,322),fill='#d5dad8',width=2)
    return image


def foothills(backdrop):
    # The source sky is a linear gradient; its top and bottom colors are
    # visible at the edges. Remove it above the snowline to isolate the pines.
    cut = backdrop.copy()
    p = cut.load()
    for y in range(cut.height):
        bg = mix((91,135,166), (198,218,231), y/(cut.height-1))
        for x in range(cut.width):
            r,g,b,a = p[x,y]
            if y < 311 and max(abs(c-v) for c,v in zip((r,g,b),bg)) < 6:
                p[x,y] = (0,0,0,0)
                continue
            l = (.27*r+.53*g+.2*b)/255
            shade = mix((27,55,78), (200,221,222), l)
            if g-r > 20 and g >= b:
                shade = mix((14,63,76),(105,162,162),l)
            elif r > 140 and abs(r-g) < 14:
                shade = mix(shade,(207,226,228),.18)
            p[x,y] = (*shade,a)
    plane = Image.new('RGBA',SIZE)
    shape = cut.resize((1100, 445), LANCZOS)
    plane.alpha_composite(shape, (10,155))
    # Continue the narrow side margins with the source edges.
    plane.paste(plane.crop((10,0,11,SIZE[1])).resize((10,SIZE[1])),(0,0))
    plane.paste(plane.crop((1109,0,1110,SIZE[1])).resize((10,SIZE[1])),(1110,0))
    return plane


def ice_tile(source, ledge):
    w,h = 64,24
    tile = Image.new('RGBA',(w,h))
    draw = ImageDraw.Draw(tile)
    for y in range(h):
        draw.line((0,y,w,y),fill=mix((167,211,217),(70,111,135),y/(h-1)))
    draw.polygon([(0,2),(21,6),(15,19),(4,24),(0,15)],fill='#8cbdc7')
    draw.polygon([(11,24),(24,7),(34,5),(26,16)],fill='#a8ced2')
    draw.polygon([(30,24),(44,7),(56,5),(49,19)],fill='#6f9fae')
    draw.polygon([(53,23),(59,12),(64,8),(63,19)],fill='#92bfc7')
    snow = ImageOps.colorize(source.convert('L').resize((w,7),LANCZOS),
                             (150,192,209),(244,249,245))
    tile.paste(snow,(0,0))
    draw.line([(0,7),(11,6),(19,9),(30,6),(39,7),(49,5),(58,7),(63,7)],fill='#9acddd',width=2)
    if ledge:
        for x,y in [(0,18),(9,20),(25,16),(32,22),(49,18),(61,20)]:
            draw.polygon([(x,y),(x+4,y+2),(x+9,y-1),(x+9,h),(x,h)],fill=(0,0,0,0))
    return tile


def actors(world, role):
    path = 'side-'+role+'.png'
    meta = next(v for v in world['actors'].values() if v['path']==path)
    data = bundle('catalog-offline/illustrated/'+path+'.json')
    src = decode(data[path], meta['sha256'])
    fw,fh = meta['frameWidth'],meta['frameHeight']
    box = meta['idleBox']
    hero = role=='player'
    frame_w,frame_h = (64,48) if hero else (51,45)
    frames = range(16) if hero else meta['clips']['run']
    sheet = Image.new('RGBA',(frame_w*len(frames),frame_h))
    scale = (44 if hero else 35)/(box['bottom']-box['top'])
    for i, index in enumerate(frames):
        x,y = index%meta['cols']*fw, index//meta['cols']*fh
        frame = src.crop((x,y,x+fw,y+fh))
        # One anchor and scale for the entire clip preserve stride and lift.
        center = (box['left']+box['right'])/2
        left = round(frame_w/2-center*scale)
        top = round((48 if hero else 43)-box['bottom']*scale)
        cell = Image.new('RGBA',(frame_w,frame_h))
        # Bring the hero's warm cape and the guard's copper armor forward at game scale.
        pixels = frame.load()
        for py in range(frame.height):
            for px in range(frame.width):
                r,g,b,a = pixels[px,py]
                if not a:
                    continue
                if hero:
                    color = (min(255,round(r*1.14)),min(255,round(g*1.08)),min(255,round(b*1.07)))
                elif abs(r-g)<26 and abs(g-b)<26:
                    color = (min(255,round(r*1.25)),round(g*.85),round(b*.66))
                else:
                    color = (min(255,round(r*1.08)),round(g*.88),round(b*.84))
                pixels[px,py] = (*color,a)
        cell.alpha_composite(frame.resize((round(fw*scale),round(fh*scale)),LANCZOS),(left,top))
        sheet.paste(cell,(i*frame_w,0))
    return sheet


def pickups(bundle_data):
    records = bundle_data['manifest']['world']['records']
    sheet = Image.new('RGBA',(96,32))
    for index,key in enumerate(('loot_heart','loot_gem','loot_melee')):
        record = records[key]
        img = decode(bundle_data['assets'][record['path']],record['sha256'])
        img = img.crop(img.getchannel('A').point(lambda alpha: 255 if alpha>28 else 0).getbbox())
        if key=='loot_gem':
            warm = ImageOps.colorize(img.convert('L'), (133,37,48),(255,202,108)).convert('RGBA')
            warm.putalpha(img.getchannel('A'))
            img = warm
        if key=='loot_melee':
            img = img.rotate(35,Image.Resampling.BICUBIC,expand=True)
        img.thumbnail((27,27),LANCZOS)
        cell = Image.new('RGBA',(32,32))
        cell.alpha_composite(img,((32-img.width)//2,(32-img.height)//2))
        edge = cell.getchannel('A').filter(ImageFilter.MaxFilter(3))
        outline = Image.new('RGBA',cell.size,(30,44,59))
        outline.putalpha(edge)
        outline.alpha_composite(cell)
        sheet.paste(outline,(index*32,0))
    return sheet


def main():
    winter = bundle('expanded-worlds/illustrated-winter.json')['records']
    art = bundle('catalog-offline/illustrated/world.json')
    world = art['manifest']
    pickups(art).save(OUT/'boreal-pickups.png',optimize=True)
    def source(slot):
        record = winter[slot]
        return decode(record['png'],record['sha256'])
    sky().save(OUT/'boreal-sky.webp',quality=93,method=6)
    foothills(source('side_background')).save(OUT/'boreal-pines.webp',quality=93,method=6)
    for slot in ('floor','platform'):
        ice_tile(source(slot),slot=='platform').save(OUT/f'boreal-{slot}.png')
    for role in ('player','enemy'):
        actors(world,role).save(OUT/f'boreal-{role}.png', optimize=True)


if __name__ == '__main__':
    main()
