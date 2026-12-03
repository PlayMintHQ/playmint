"""Bake the comparison from previously approved sources. No provider requests."""
import argparse
import base64
import io
import json
import math
import os
from pathlib import Path

import numpy as np
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[2]
# Shared shade ramps keep the cast, masonry and light sources in the same world.
RAMPS = {
    'quest': '171527 31233e 594060 986678 db9390 ffe1aa 202744 384269 57638e 8696b8 cbd3d3 313d41 495b4c 788158 a7a26e 533039 884542 bb6244 eda55c',
    'runner': '152437 254446 32604a 4f8450 85ac5c c6d680 294064 426b90 6aaab6 a7d8ca e9efc3 462b37 774036 ac5d38 d87e44 f1ae5c ffe098',
    'arena': '151c31 293348 42485c 65697b 9799a3 d5d0bf 123545 265069 367793 6cb5c6 b7eeeb 532b37 8b403f c26242 f38e44 ffe196 3c4540 717957 a3a275',
}


def finish(image, mode, size):
    im = image.resize(size, Image.Resampling.LANCZOS)
    alpha = im.getchannel('A').point(lambda a: 255 if a >= 110 else 0)
    rgb = ImageEnhance.Contrast(im.convert('RGB')).enhance(1.18)
    rgb = rgb.filter(ImageFilter.UnsharpMask(1, 150, 2))
    palette = Image.new('P', (1, 1))
    stops = [tuple(bytes.fromhex(value)) for value in RAMPS[mode].split()]
    # Interpolate within each rising material ramp. Never blend across the
    # reset from its highlight to the next material's shadow.
    colors = bytearray()
    for i, stop in enumerate(stops):
        colors.extend(stop)
        if i and sum(stop) > sum(stops[i-1]):
            for weight in (.25, .5, .75):
                colors.extend(round(a*(1-weight)+b*weight) for a,b in zip(stops[i-1],stop))
    palette.putpalette(colors + colors[:3] * (256 - len(colors)//3))
    ink = rgb.quantize(palette=palette, dither=Image.Dither.NONE).convert('RGBA')
    ink.putalpha(alpha)
    # A one-pixel silhouette rim stays stable between poses.
    rim = Image.new('RGBA', size, '#' + RAMPS[mode][:6])
    rim.putalpha(alpha.filter(ImageFilter.MaxFilter(3)))
    rim.alpha_composite(ink)
    return rim


def pack_file(image, width):
    out = io.BytesIO()
    image.save(out, 'WEBP', lossless=True, method=5)
    return dict(width=width, height=image.height, data=base64.b64encode(out.getvalue()).decode())


def stride(pose, phase, fighting):
    # Offset the leading and trailing legs independently below the pelvis.
    pixels = np.array(pose)
    y, x = np.indices(pixels.shape[:2])
    h, w = pixels.shape[:2]
    reach = np.sin(phase * math.pi / 2)
    if fighting:
        dx = reach * np.clip((h*.67-y)/(h*.42), 0, 1) * 3
    else:
        dx = reach * np.clip((y-h*.53)/(h*.34), 0, 1) * np.tanh((x-w*.5)/4) * 4
    return Image.fromarray(pixels[y, np.clip(np.rint(x-dx).astype(int), 0, w-1)])


def runner_sheet():
    atlas = ROOT/'public/assets/atlas'
    frames = {f['filename']: f for f in json.loads((atlas/'atlas.json').read_text())['frames']}
    source = Image.open(atlas/'atlas.png').convert('RGBA')
    names = [f'{act}-{i+1}' for act,n in [('run',8),('jump',5),('crouch',3),('idle',4),('shot',4),('hurt',2)] for i in range(n)]
    strip = Image.new('RGBA', (80*len(names), 80))
    for i, name in enumerate(names):
        f = frames[name]['frame']
        x,y,w,h = (f[k] for k in ('x','y','w','h'))
        crop = source.crop((x,y,x+w,y+h))
        sprite = finish(crop, 'runner', (w*2,h*2))
        strip.alpha_composite(sprite, (i*80+(80-sprite.width)//2, 75-sprite.height))
    return dict(frames=len(names), rig=dict(anchorY=75/80, names=names), files=[pack_file(strip,80)])


def boss_sheet(role):
    # Preserve the named encounter's original equipment and silhouette.
    source = Image.open(ROOT/f'public/assets/bosses/{role}.png').convert('RGBA')
    picture = finish(source, 'quest', source.size)
    w,h = picture.size
    strip = Image.new('RGBA', ((w+12)*8,h+8))
    for i in range(8):
        pose = stride(picture, i%4, i>=4)
        strip.alpha_composite(pose,(i*(w+12)+6,4))
    return dict(frames=8, rig=dict(identity=role,anchorY=(h+4)/(h+8)), files=[pack_file(strip,w+12)])


def bake(mode, slots):
    result = {}
    for role, slot in slots.items():
        f = slot['files'][-1]
        src = Image.open(io.BytesIO(base64.b64decode(f['data']))).convert('RGBA')
        count = slot['frames']
        actor = bool(slot.get('rig'))
        width = 96 if actor else min(f['width'], 512 if role in ('floor','sky') else 192)
        height = round(width*f['height']/f['width'])
        frames = 8 if actor else count
        sheet = Image.new('RGBA', (width*frames, height))
        for i in range(frames):
            idx = (0 if i < 4 else count//2) if actor else i
            crop = src.crop((idx*f['width'],0,(idx+1)*f['width'],f['height']))
            img = finish(crop, mode, (width,height))
            if actor:
                img = stride(img,i%4,i>=4)
            if role == 'ground':
                draw = ImageDraw.Draw(img)
                for x in range(0,width,4):
                    y = 2 + round(2*math.sin(2*math.pi*x/width*4))
                    draw.line((x,y,x+3,y), fill='#c6b47a')
            sheet.alpha_composite(img,(i*width,0))
        result[role] = dict(frames=frames, files=[pack_file(sheet,width)], rig=slot.get('rig'))
    if mode == 'quest':
        for role in ('dragon','champion'):
            result[role] = boss_sheet(role)
    if mode == 'runner':
        result['hero'] = runner_sheet()
    return result


if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('--key-file', type=Path, required=True)
    aes = AESGCM(args.parse_args().key_file.read_bytes())
    for mode in RAMPS:
        path = ROOT/f'public/art-trial/{mode}.bin'
        data = path.read_bytes()
        pack = json.loads(aes.decrypt(data[:12],data[12:],None))
        retro = bake(mode,pack['styles']['illustrated'])
        if pack['styles'].get('retro') == retro:
            continue
        pack['styles']['retro'] = retro
        iv = os.urandom(12)
        tmp = path.with_suffix('.tmp')
        tmp.write_bytes(iv + aes.encrypt(iv,json.dumps(pack,separators=(',',':')).encode(),None))
        tmp.replace(path)
