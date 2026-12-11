"""Build the ford from the same verified source pixels used in the 16-bit study."""
import math
import random
import runpy
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

root = Path(__file__).resolve().parents[1]
study = runpy.run_path(str(root / 'scripts/build-snes-studies.py'))
art = study['ART']
out = root / 'public/assets/themes/quest-looks'
nearest = Image.Resampling.NEAREST
forest = art['side_background']
forest.crop((20, 0, 468, 224)).convert('RGB').save(out / 'ford-forest.png')

for name, source in [('bank', 'floor'), ('ledge', 'platform')]:
    patch = art[source].crop((0, 0, 16, 12)).resize((32, 24), nearest)
    tile = Image.new('RGBA', (64, 24))
    tile.paste(patch)
    tile.paste(ImageOps.mirror(patch), (32, 0))
    tile.save(out / f'ford-{name}.png')

# The archive's walk clip contains clipped fragments. The four coiling poses
# keep both the head and tail in frame as a serpent moves along its patrol.
snake = Image.new('RGBA', (51*4, 45))
for i in range(4):
    cel = study['frame']('side-snake', 'idle', i).resize((40, 42), nearest)
    snake.alpha_composite(cel, (51*i+1, 2))
snake.save(out / 'ford-serpent.png')
art['collectible'].save(out / 'ford-gem.png')

# Above the level's flat walk surface, the handrails sag between the posts.
rail = Image.new('RGBA', (256, 29))
d = ImageDraw.Draw(rail)
def cable(x):
    return round(6 + 13*math.sin(math.pi*(x-13)/230))
for x in range(14, 244, 12):
    d.line((x, cable(x), x, 28), fill='#746856')
for x in range(13, 243):
    y = cable(x)
    d.line((x, y, x+1, cable(x+1)), fill='#473b38', width=2)
    if x%4 < 2:
        d.point((x, y), fill='#b19871')
for x in [13, 243]:
    d.rectangle((x-2, 1, x+2, 28), fill='#463a33')
    d.rectangle((x-1, 2, x+1, 28), fill='#8a694b')
    d.line((x-2, 6, x+2, 6), fill='#d9bb8a')
rail.save(out / 'ford-rail.png')

# The river is seen through a cut in the mossy bank. Keep the two shore edges
# transparent outside this cut so they meet the engine's ground at any resolution.
w, h = 256, 152
reflected = ImageOps.flip(forest.crop((95, 117, 351, 189))).resize((w, h), nearest)
colors = {p[:3] for _, p in reflected.getcolors()}
water = study['map_colors'](reflected, {c:tuple(round(.44*v+.56*t) for v,t in zip(c,(24,79,91))) for c in colors})
rng = random.Random(23)
ripples = [(rng.randrange(w),rng.randrange(6,h),rng.randrange(3,14),rng.choice(('#619293','#57888c','#80abaa'))) for _ in range(150)]
sheet = Image.new('RGBA', (w*6, h))
for frame in range(6):
    image = water.copy()
    d = ImageDraw.Draw(image)
    for n,(x,y,length,color) in enumerate(ripples):
        dx = round(3*math.sin(2*math.pi*(frame/6+n*.17)))
        d.line((x+dx,y,x+dx+length,y), fill=color)
    mask = Image.new('L', image.size)
    m = ImageDraw.Draw(mask)
    for y in range(h):
        inset = min(58, y//4) + round(2*math.sin(y*.32))
        m.line((8+inset,y,248-inset,y), fill=255)
    image.putalpha(mask)
    for x,y,r in [(24,20,13),(32,30,9),(43,38,7),(225,24,15),(215,29,8),(202,42,5)]:
        d.ellipse((x-r-2,y-2,x+r+3,y+2), fill='#99b8aa')
        d.polygon([(x-r,y),(x-r+3,y-5),(x,y-8),(x+r-3,y-5),(x+r,y),(x,y+1)],fill='#354e52')
        d.polygon([(x-r+3,y-5),(x,y-8),(x+3,y-6),(x-2,y-3)],fill='#829995')
    for post in (13,243):
        d.rectangle((post-2,0,post+2,16),fill='#554538')
        d.line((post-1,2,post-1,15),fill='#977252')
    for x in range(11,246,4):
        d.rectangle((x,0,x+3,4),fill='#553b35')
        d.line((x,0,x+2,0),fill=('#cf9e68','#c18b59','#ddb47d')[(x//4)%3])
        d.line((x+1,2,x+2,2),fill='#936b4c')
    sheet.paste(image,(frame*w,0))
sheet.save(out / 'ford-crossing.png')

# A leaning wooden waymarker at the destination, with a pennant in the water
# palette and the same faceted stone the player collected on the bridge.
sign = Image.new('RGBA', (48, 57))
d = ImageDraw.Draw(sign)
d.ellipse((4,51,43,56),fill='#243739')
d.polygon([(7,51),(11,45),(21,42),(33,46),(39,52),(26,54)], fill='#4b645c')
d.line([(9,50),(16,46),(23,45),(30,47)],fill='#a3af8b')
d.polygon([(17,48),(19,5),(23,3),(22,49)],fill='#443b35')
d.line((19,43,21,5),fill='#a68561',width=2)
d.polygon([(23,9),(31,10),(44,7),(39,14),(46,17),(33,21),(23,20)],fill='#293e4b')
d.polygon([(23,8),(31,9),(43,7),(37,13),(43,15),(32,18),(23,17)],fill='#4e9492')
d.line([(23,8),(32,10),(40,8)],fill='#afc9ad')
d.line((23,17,31,18),fill='#326c72')
for y in (22,25):
    d.line((17,y,24,y-1),fill='#ddba86')
sign.alpha_composite(art['collectible'], (18, 0))
sign.save(out / 'ford-waymarker.png')
