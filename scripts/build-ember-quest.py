"""Bake the playable ember quest from the same verified pixels as its art study."""
import json
import runpy
from pathlib import Path
from PIL import Image, ImageChops, ImageOps

root = Path(__file__).resolve().parents[1]
study = runpy.run_path(str(root / 'scripts/build-snes-studies.py'))
out = root / 'public/assets/themes/quest-looks'
frame = study['frame']
nearest = Image.Resampling.NEAREST

sky = study['dusk_background']()
panorama = Image.new('RGBA', (448, 224))
panorama.paste(ImageOps.mirror(sky.crop((0, 0, 96, 224))))
panorama.paste(sky, (96, 0))
right = study['dusk_background'](moon=False).crop((160, 0, 256, 224))
panorama.paste(ImageOps.mirror(right), (352, 0))
panorama.convert('RGB').save(out / 'ember-sky.png')
gate = study['gate']()
gate.putalpha(ImageChops.difference(gate.convert('RGB'), sky.convert('RGB')).convert('L').point(lambda p: 255 if p else 0))
gate.crop((5, 101, 91, 195)).save(out / 'ember-gate.png')

for role, source in [('floor', 'floor'), ('ledge', 'platform')]:
    image = study['ART'][source].crop((0, 0, 16, 12))
    colors = {p[:3] for _, p in image.getcolors()}
    # Oxidized moss and violet stone retain the luminance of the authored tiles.
    image = study['map_colors'](image, {c: (round(c[0]*.78+16), round(c[1]*.70+8), round(c[2]*.74+24)) for c in colors})
    image = image.resize((32, 24), nearest)
    tile = Image.new('RGBA', (64, 24))
    tile.paste(image)
    tile.paste(ImageOps.mirror(image), (32, 0))
    tile.save(out / f'ember-{role}.png')


def sheet(actor, clips, cell, cols, size, offset, filename):
    images = [frame(actor, clip, i) for clip in clips for i in range(len(study['META'][actor]['clips'][clip]))]
    palettes = {
        'side-dragon': {(55,14,36):(64,29,53), (82,12,30):(102,37,48), (107,19,22):(150,54,49),
                        (163,37,21):(205,81,56), (89,43,11):(105,61,55), (135,76,20):(155,93,64)},
        'side-lizard': {(76,25,116):(40,37,66), (123,22,148):(72,55,87), (163,21,154):(109,72,100),
                        (199,26,161):(158,92,114), (237,78,176):(205,139,145)}
    }
    result = Image.new('RGBA', (cols*cell[0], ((len(images)+cols-1)//cols)*cell[1]))
    for i, image in enumerate(images):
        if actor in palettes:
            image = study['map_colors'](image, palettes[actor])
        canvas = Image.new('RGBA', cell)
        canvas.alpha_composite(image.resize(size, nearest), offset)
        result.paste(canvas, ((i % cols)*cell[0], (i // cols)*cell[1]))
    result.save(out / filename)


sheet('side-hero', ['run', 'walk', 'idle', 'jump', 'attack'], (96, 48), 8, (70, 51), (22, 2), 'ember-samurai.png')
sheet('side-lizard', ['walk'], (51, 45), 6, (64, 64), (-4, -19), 'ember-lizard.png')
sheet('side-dragon', ['idle', 'attack'], (200, 64), 5, (144, 64), (3, 0), 'ember-dragon.png')

# Half-open horizontal spans in the padded dragon cells. The three flame colors
# are absent in the dragon's idle and raised-head poses.
fire = {(255, 141, 7), (255, 214, 133), (242, 74, 2)}
masks = []
for i in range(7):
    image = frame('side-dragon', 'attack', i)
    spans = []
    for y in range(image.height):
        start = None
        for x in range(image.width + 1):
            pixel = image.getpixel((x, y)) if x < image.width else (0, 0, 0, 0)
            if pixel[3] and pixel[:3] in fire:
                if start is None:
                    start = x
            elif start is not None:
                spans.append([y, start + 3, x + 3])
                start = None
    masks.append(spans)
assert [bool(m) for m in masks] == [False]*3 + [True]*4
(out / 'ember-fire.json').write_text(json.dumps(masks, separators=(',', ':')) + '\n')
