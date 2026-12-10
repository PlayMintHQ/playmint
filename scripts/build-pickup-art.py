"""Rebuild the local pickup sprites. The heart, flame, blade, shield and magnet
silhouettes derive from src/game/loot/art.js at PlayMint commit 71be387."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

sprites = [
    ('ff506a', ['.22..22.', '23322332', '23333222', '.222222.', '..2222..', '...22...']),
    ('ff8138', ['....3...', '...32...', '..322.2.', '.322222.', '.222332.', '.223332.', '..2332..', '...22...']),
    ('93dfff', ['.....23.', '....233.', '...2332.', '.22232..', '..322...', '..22.2..', '.32.....', '22......']),
    ('fc6373', ['.33..33.', '.33..33.', '.22..22.', '.22..22.', '.222222.', '..2222..']),
    ('55d9e8', ['...22...', '.233322.', '23333322', '23222222', '.232222.', '..2222..', '...22...']),
    ('ffbd59', ['..3.3.3.', '..2.2.2.', '.32.2.23', '.2..2..2', '....2...', '...222..', '...232..']),
    ('ba92ff', ['.....33.', '....32..', '...32...', '..32222.', '.22232..', '...32...', '..32....', '.32.....']),
]
out = Image.new('RGBA', (32 * len(sprites), 32))
for i, (color, rows) in enumerate(sprites):
    glyph = Image.new('RGBA', (32, 32))
    draw = ImageDraw.Draw(glyph)
    for y, row in enumerate(rows):
        for x, value in enumerate(row):
            if value != '.':
                left, top = 4 + 3*x, (32-3*len(rows))//2 + 3*y
                draw.rectangle((left,top,left+2,top+2), fill='#fff2ca' if value == '3' else '#' + color)
    # A two-tone contour keeps the silhouettes legible on snow, paper and dark arenas.
    tile = Image.new('RGBA',glyph.size,'#f9e9c0')
    tile.putalpha(glyph.getchannel('A').filter(ImageFilter.MaxFilter(7)))
    shadow = Image.new('RGBA',glyph.size,'#251d34')
    shadow.putalpha(glyph.getchannel('A').filter(ImageFilter.MaxFilter(5)))
    tile.alpha_composite(shadow)
    tile.alpha_composite(glyph)
    out.paste(tile,(32*i,0))
out.save(Path(__file__).resolve().parents[1] / 'public/assets/quest-pickups.png',optimize=True)
