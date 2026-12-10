"""Rebuild the two Action Quest looks from the shipped artwork. Requires Pillow."""
from pathlib import Path
import json
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1] / "public/assets"
OUT = ROOT / "themes/quest-looks"
OUT.mkdir(exist_ok=True)
ATLAS = Image.open(ROOT / "atlas/atlas.png").convert("RGBA")
FRAMES = {f["filename"]: f["frame"] for f in json.loads((ROOT / "atlas/atlas.json").read_text())["frames"]}


def rgba(path):
    return Image.open(ROOT / path).convert("RGBA")


def piece(name):
    f = FRAMES[name]
    return ATLAS.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))


def tint(image, stops):
    """Grade the original pixel clusters while preserving every alpha edge."""
    lut = Image.new("RGB", (256, 1))
    for (lo, a), (hi, b) in zip(stops, stops[1:]):
        for n in range(lo, hi + 1):
            t = (n - lo) / (hi - lo)
            lut.putpixel((n, 0), tuple(round(c + (d - c) * t) for c, d in zip(a, b)))
    gray = image.convert("L")
    result = Image.merge("RGB", tuple(gray.point(channel.tobytes()) for channel in lut.split())).convert("RGBA")
    result.putalpha(image.getchannel("A"))
    return result


def stamp(canvas, item, x, bottom, width, flip=False):
    item = ImageOps.mirror(item) if flip else item
    height = round(width * item.height / item.width)
    canvas.alpha_composite(item.resize((width, height), Image.Resampling.NEAREST), (x, bottom - height))


def save(image, name):
    image.save(OUT / (name + ".png"), optimize=True)


def extend_panorama(image, padding):
    """Continue both edges so the camera can pan behind the level."""
    result = Image.new("RGBA", (image.width + 2 * padding, image.height))
    result.paste(image, (padding, 0))
    result.paste(ImageOps.mirror(image.crop((0, 0, padding, image.height))), (0, 0))
    result.paste(ImageOps.mirror(image.crop((image.width-padding, 0, image.width, image.height))), (padding+image.width, 0))
    return result


def village():
    sky = tint(rgba("themes/winter/bg-1.png"), [(0,(30,32,63)),(45,(43,50,91)),(95,(105,106,155)),
        (145,(221,153,163)),(175,(249,192,158)),(255,(255,225,182))])
    mountains = tint(rgba("themes/winter/bg-2.png"), [(0,(39,43,78)),(65,(72,74,114)),
        (110,(129,123,166)),(170,(206,180,198)),(255,(252,223,213))])
    sky.alpha_composite(mountains)
    save(extend_panorama(sky, 64), "village-sky")
    near = tint(rgba("themes/winter/bg-3.png"), [(0,(42,44,74)),(52,(66,68,101)),
        (112,(132,130,172)),(166,(189,176,203)),(235,(243,218,216)),(255,(255,239,224))])
    chalet = tint(piece("house"), [(0,(37,36,59)),(48,(74,58,77)),(91,(141,85,79)),
        (140,(177,132,147)),(204,(209,202,233)),(255,(255,235,222))])
    # Relight the panes already drawn in the chalet gable and dormer.
    panes = ImageDraw.Draw(chalet)
    for x, y, w, h in [(58,58,4,5),(64,58,3,5),(123,41,3,4)]:
        panes.rectangle((x,y,x+w-1,y+h-1), fill=(255,200,112,255))
        panes.point((x,y),fill=(255,230,161,255))
    pine = tint(piece("pine-snow"), [(0,(41,44,67)),(60,(59,74,100)),(135,(117,127,162)),
        (212,(199,194,221)),(255,(241,224,225))])
    for x, y, w, flip in [(65,194,44,True),(178,193,63,False),(326,190,43,True),(432,206,82,False),
                          (589,197,54,True),(743,207,69,False)]:
        # A shallow contact shadow and snow at the sill anchor each cabin to the bank.
        bank = ImageDraw.Draw(near)
        bank.ellipse((x-2,y-3,x+w+3,y+1),fill=(113,112,151,255))
        stamp(near,chalet,x,y,w,flip)
        bank.line((x+w//6,y-1,x+w//3,y-1),fill=(197,187,209,255))
    for x, y, w in [(59,184,22),(278,184,29),(403,187,24),(545,190,20),(679,183,25)]:
        stamp(near,pine,x,y,w)
    save(near,"village-houses")


def engraving(image, shades, *, light):
    """Edge ink follows the original drawing. Diagonal cuts break up solid shadows."""
    tones = image.convert("L")
    values = sorted({v for v, a in zip(tones.tobytes(), image.getchannel("A").tobytes()) if a})
    shade_by_tone = {v: shades[round(i * (len(shades)-1) / max(1,len(values)-1))] for i,v in enumerate(values)}
    out = Image.new("RGBA",image.size)
    pixels, alpha, levels = out.load(), image.getchannel("A").load(), tones.load()
    for y in range(image.height):
        for x in range(image.width):
            if not alpha[x,y]:
                continue
            tone = levels[x,y]
            value = shade_by_tone[tone]
            # Broken diagonal strokes and a finer crosscut in the deepest shade.
            stroke = (y + x//2 + y//31) % 8
            if value < 205 and stroke == 0:
                value = max(37, value - (24 if light else 46))
            elif value < 153 and (y - x//2) % 13 == 0:
                value = min(228, value + 34)
            elif x and alpha[x-1,y] and levels[x-1,y] > tone + 12:
                value = max(42, value - (15 if light else 46))
            # Tiny, deterministic paper flecks in the lightest areas.
            if (x*37 + y*61 + x*y*7) % 157 == 3:
                value -= 8
            pixels[x,y] = (min(255,value+9),min(255,value+5),max(0,value-7),alpha[x,y])
    return out


def forest():
    far = engraving(rgba("themes/forest/bg_far.png"), [236,226,217,205,193,183,170], light=True)
    mid = engraving(rgba("themes/forest/bg_mid.png"), [137,159,179,198,215,228,238], light=False)
    save(extend_panorama(far, 192),"ink-paper")
    save(extend_panorama(mid, 144),"ink-trees")
    ground = rgba("themes/forest/forest-surface.png").resize((64,24), Image.Resampling.NEAREST)
    ledge = rgba("themes/forest/forest-ledge.png").resize((64,24), Image.Resampling.NEAREST)
    for img,name in [(ground,"ink-ground"),(ledge,"ink-ledge")]:
        ink = engraving(img,[37,58,76,103,127,153,181,210,231],light=False)
        if name == "ink-ledge":
            edge = ImageDraw.Draw(ink)
            edge.line((0,0,ink.width-1,0),fill=(43,42,38,255))
            edge.line((0,1,ink.width-1,1),fill=(248,240,214,255))
        save(ink,name)
    # No resampling for animated actors: all nine cells and all atlas rectangles stay aligned.
    actor_ramp = [(0,(30,30,30)),(46,(52,50,47)),(94,(91,86,76)),
                  (151,(164,152,127)),(205,(221,209,176)),(255,(253,245,219))]
    save(tint(rgba("dude.png"),actor_ramp),"ink-hero")
    save(tint(ATLAS,actor_ramp),"ink-atlas")


if __name__ == "__main__":
    village()
    forest()
