"""Compose three 256×224 art studies from the bundled, checksum-verified native pixel art."""
from pathlib import Path
import hashlib
import io
import json
import math
import random
import zipfile

from PIL import Image, ImageDraw, ImageFont, ImageOps

OUT = Path(__file__).resolve().parents[1] / 'docs/bogdan-optimisations/etudes-16bits'
N = Image.Resampling.NEAREST
ART = {}
with zipfile.ZipFile(OUT/'sources.zip') as archive:
    META = json.loads(archive.read('manifest.json'))['records']
    for key, record in META.items():
        raw = archive.read(record['path'])
        assert hashlib.sha256(raw).hexdigest() == record['sha256']
        img = Image.open(io.BytesIO(raw)).convert('RGBA')
        assert img.size == (record['width'], record['height'])
        ART[key] = img


def frame(name, clip, index=0):
    data = META[name]
    seq = data['clips'][clip]
    n = seq[index % len(seq)]
    w,h = data['frameWidth'], data['frameHeight']
    x,y = n % data['cols'] * w, n // data['cols'] * h
    return ART[name].crop((x,y,x+w,y+h))


def plant(canvas, image, x, ground):
    canvas.alpha_composite(image,(x-image.width//2,ground-image.height))


def map_colors(image, palette):
    indexed=image.convert('RGB').convert('P', palette=Image.Palette.ADAPTIVE, colors=256)
    entries=indexed.getpalette()
    for i in range(0,len(entries),3):
        rgb=tuple(entries[i:i+3])
        entries[i:i+3]=palette.get(rgb,rgb)
    indexed.putpalette(entries)
    result=indexed.convert('RGBA')
    result.putalpha(image.getchannel('A'))
    return result


def foot_shadow(canvas,x,y,width):
    ImageDraw.Draw(canvas).ellipse((x-width//2,y-2,x+width//2,y+1),fill='#273537')


def mist():
    img = ART['side_background'].crop((38,0,294,224))
    d=ImageDraw.Draw(img)
    # The far bank reflects in a hand-laid band of water. Its broken horizontal
    # spans stay on the same pixel grid as the forest and the foreground actors.
    water_top=175
    reflection=ImageOps.flip(img.crop((0,135,256,175))).resize((256,49),N)
    colors={p[:3] for _,p in reflection.getcolors(256)}
    palette={c:tuple(round(.5*v+.5*b) for v,b in zip(c,(22,77,92))) for c in colors}
    img.alpha_composite(map_colors(reflection,palette),(0,water_top))
    gen=random.Random(23)
    for _ in range(188):
        x,y=gen.randrange(256),gen.randrange(water_top,224)
        d.line((x,y,x+gen.choice([1,2,4,7,10]),y), fill=gen.choice(('#528989','#4d8888','#679b96')))
    def bank(left,right,y):
        d.rectangle((left,y+10,right,224),fill='#101f25')
        for x in range(left,right+1,16):
            img.alpha_composite(ART['floor'],(x,y))
        for _ in range((right-left)//2):
            x=gen.randint(left,right); yy=gen.randint(y+15,223)
            d.line((x,yy,x+gen.randrange(1,6),yy),fill='#243837')
    bank(-5,58,158);bank(187,257,153)
    img.alpha_composite(ART['platform'],(182,153))
    # Broken rock at the waterline softens the transition from tile to bank.
    for x,y,w in [(47,188,11),(58,193,9),(66,200,7),(176,192,9),(184,180,13),(163,203,5)]:
        d.ellipse((x-w,y-1,x+w+3,y+3),fill='#78a6a0')
        d.polygon([(x-w,y),(x-w+2,y-5),(x,y-8),(x+w-2,y-5),(x+w,y),(x+1,y+1)],fill='#344c51')
        d.polygon([(x-w+2,y-5),(x,y-8),(x+4,y-6),(x+1,y-3)],fill='#708783')
    for x in (4,13,35,194,204,245):
        base=153 if x>185 else 158
        d.line([(x-2,base-3),(x,base),(x+2,base-4)],fill='#517443')
        d.point((x+3,base-5),fill='#abb867')
    # Suspension bridge, two cables and individual slats.
    def deck(x): return round(155+8*math.sin(math.pi*(x-54)/140)-(x-54)/50)
    for x in range(54,195,3):
        y=deck(x)
        d.rectangle((x,y,x+2,y+5), fill='#423134')
        d.line((x,y,x+2,y),fill=gen.choice(('#c29563','#d5a676','#a87c59')))
        d.point((x+1,y+2),fill='#92664c')
    for x in (53,191):
        y=deck(x)
        d.rectangle((x-2,y-22,x+2,y+9),fill='#483c35')
        d.line((x-1,y-22,x-1,y+7),fill='#977455')
        d.line((x-2,y-18,x+2,y-18),fill='#e8ca85')
    points=[(x,deck(x)-15+round(4*math.sin(math.pi*(x-54)/140))) for x in range(54,194)]
    d.line(points,fill='#483a37')
    for x in range(57,193,10):
        y=points[x-54][1];d.line((x,y+1,x,deck(x)-1),fill='#846a4f')
    plant(img,frame('side-hero','run',1),78,deck(78))
    plant(img,ImageOps.mirror(frame('side-lizard','walk',4)),168,deck(168))
    plant(img,ImageOps.mirror(frame('side-snake','idle',0)),231,154)
    for x,y in [(118,134),(131,130),(144,134)]:
        plant(img,ART['collectible'],x,y)
    return img


def dusk_background(moon=True):
    original = ART['side_road_background'].crop((16,0,272,224))
    # Keep every foliage cluster; change its palette from greens to blue dusk.
    table={}
    ramp=['#11172d','#17213a','#1c2844','#24324c','#2b3958','#38445e',
          '#47506a','#505c74','#696477','#8e7280','#ab8790','#d3a898']
    colors=sorted((p[:3] for _,p in original.getcolors(256)),key=lambda p:(.25*p[0]+.58*p[1]+.17*p[2],p))
    for i,c in enumerate(colors):
        if c[0] > c[1] and c[0] > c[2]:
            target=(round(c[0]*.91+12),round(c[1]*.70+17),round(c[2]*.94+22))
        else:
            target=tuple(bytes.fromhex(ramp[round(i/(len(colors)-1)*(len(ramp)-1))][1:]))
        table[c]=target
    result=map_colors(original,table)
    # Place the moon behind the canopy by replacing only original sky pixels.
    sky=original.getpixel((0,0)); p=result.load()
    for y in range(78):
        for x in range(256):
            if original.getpixel((x,y))!=sky: continue
            r=(x-197)**2+(y-28)**2 if moon else math.inf
            color=('#f5d894' if r<13**2 else '#a59695' if r<15**2 else
                   '#585776' if r<25**2 else '#464b69' if y<22 else '#545b78')
            if r<13**2 and (x-202)**2+(y-23)**2<7**2: color='#d7bd88'
            p[x,y]=(*bytes.fromhex(color[1:]),255)
    return result


def gate():
    img=dusk_background();d=ImageDraw.Draw(img)
    # A broken gate silhouettes the arena. All decorative masonry is newly placed.
    # Stone gate on an actual landing at the path edge. The opening, arch
    # ring and front face use separate values to read at native resolution.
    cx, spring, radius, ring, feet = 48, 132, 20, 7, 187
    d.ellipse((10,182,89,194),fill='#272536')
    d.polygon([(12,181),(77,181),(90,186),(86,191),(10,191),(6,187)],fill='#4c4350')
    d.line([(8,186),(82,186),(87,184)],fill='#8f7a77')
    d.line((11,189,86,189),fill='#635563')
    dark='#312a3e'
    d.rectangle((19,130,76,184),fill=dark)
    d.pieslice((cx-radius-5,spring-radius-6,cx+radius+7,spring+radius),180,360,fill=dark)
    d.rectangle((cx-radius,spring,cx+radius,feet-4),fill='#202939')
    d.pieslice((cx-radius,spring-radius,cx+radius,spring+radius),180,360,fill='#202939')
    for left,right in [(19,28),(68,77)]:
        d.polygon([(right,131),(right+4,128),(right+4,181),(right,185)],fill='#3d3445')
        for row,y in enumerate(range(132,182,6)):
            inset=(row%3==1)
            d.rectangle((left+inset,y,right,y+4),fill=('#615763','#6b5c66','#574f5b')[row%3])
            d.line((left,y,right-2,y),fill='#81737b')
            d.point((right-2,y+3),fill='#514a59')
        for y in (130,178):
            d.rectangle((left-2,y,right+2,y+4),fill='#665a65')
            d.line((left-2,y,right+2,y),fill='#a18f87')
    for i in range(11):
        t1=math.pi+i*math.pi/11;t2=t1+math.pi/11
        def at(t,r): return (round(cx+math.cos(t)*r),round(spring+math.sin(t)*r))
        pts=[at(t1,radius),at(t1,radius+ring),at(t2,radius+ring),at(t2,radius)]
        d.polygon(pts,fill=('#83747a','#6d6170','#766876')[i%3],outline='#514857')
        d.line(pts[1:3],fill='#b6a29a')
    d.polygon([(45,103),(51,103),(50,112),(47,114)],fill='#af9581')
    for x,y in [(25,146),(73,142)]:
        d.rectangle((x-2,y+2,x+2,y+7),fill='#514154')
        d.line((x,y+6,x+2,y+11),fill='#302634',width=2)
        d.polygon([(x-2,y+5),(x-2,y),(x,y-5),(x+1,y-1),(x+3,y-3),(x+3,y+3)],fill='#e1744a')
        d.rectangle((x,y,x+1,y+4),fill='#ffdc8a')
    for x,y in [(21,124),(25,118),(29,114),(73,135),(74,175),(22,167)]:
        d.line([(x-2,y),(x+2,y-1),(x,y+3),(x+2,y+4),(x,y+7)],fill='#54665c')
        d.point((x-1,y+3),fill='#89916c')
    plant(img,ART['loot_chest_open'],48,185)
    return img


def dragon(base, hero_frame=5, dragon_frame=6):
    img=base.copy()
    foot_shadow(img,89,202,18);foot_shadow(img,190,201,57)
    plant(img,frame('side-hero','attack',hero_frame),88,202)
    # Align the authored sheet by its cell. Fire extends from the left of the dragon.
    plant(img,frame('side-dragon','attack',dragon_frame),176,202)
    return img


def sanctuary():
    img=ART['arena_floor'].resize((256,224),N);d=ImageDraw.Draw(img);rng=random.Random(46)
    # High meadow, an ochre path, and a stepped stream drawn at native resolution.
    for _ in range(1550):
        x,y=rng.randrange(256),rng.randrange(224)
        d.line((x,y,x+rng.choice([0,1,1,2]),y),fill=rng.choice(('#ae803b','#9c6a30','#b28640')))
    for y in range(224):
        mid=round(137-29*math.sin(y*.018+.6))
        width=16+int(y*.035)
        d.line((mid-width,y,mid+width,y),fill='#be904d')
        d.point((mid-width+rng.randrange(-2,3),y),fill='#cc9b58')
    def edge(y):
        return 34+2*round(6*math.sin(y*.034)+3*math.sin(y*.087))
    for y in range(224):
        e=edge(y)
        d.line((0,y,e-3,y),fill='#316269')
        d.line((e-6,y,e-3,y),fill='#58908b')
        d.line((e-2,y,e,y),fill='#94adaa')
        d.line((e+1,y,e+3,y),fill='#6b583c')
    for _ in range(140):
        y=rng.randrange(224);x=rng.randrange(max(1,edge(y)-7))
        d.line((x,y,min(edge(y)-6,x+rng.randrange(1,7)),y),fill=rng.choice(('#3d7578','#518987')))
    for _ in range(80):
        x,y=rng.randrange(54,253),rng.randrange(224)
        mid=137-29*math.sin(y*.018+.6)
        if abs(x-mid)<25:continue
        d.line([(x-2,y-1),(x,y+1),(x+2,y-3)],fill='#826e35')
        d.point((x+3,y-3),fill='#cfab53')
    # Path stepping stones make a clear approach to the source monument.
    for x,y in [(121,130),(119,139),(123,149),(127,159),(130,169)]:
        d.polygon([(x-6,y),(x-4,y-2),(x+3,y-2),(x+6,y),(x+2,y+2),(x-5,y+2)],fill='#79685b')
        d.line((x-4,y-2,x+3,y-2),fill='#c5a67b')
    entries=[]
    for x,feet,flip in [(18,53,True),(71,46,False),(209,40,True),(253,76,False),
                        (76,104,False),(222,112,True),(269,154,False),(41,257,False),(239,263,True)]:
        entries.append((feet,x,ImageOps.mirror(ART['road_cover']) if flip else ART['road_cover']))
    entries += [(126,146,ART['cover']),(137,206,ART['obstacle']),(193,210,ART['road_obstacle']),
                (165,127,frame('arena-hero','up_walk',2)),(157,181,frame('arena-mole','left_idle'))]
    for feet,x,im in sorted(entries,key=lambda e:e[0]):
        if feet in (157,165):foot_shadow(img,x,feet,14)
        plant(img,im,x,feet)
    return img


def save_scene(img,name):
    img.convert('RGB').resize((768,672),N).save(OUT/(name+'.png'),optimize=True)


def fonts(size,bold=False):
    family='DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf'
    return ImageFont.truetype(family,size)


def plates(scenes):
    # Labels sit outside the native canvases.
    board=Image.new('RGB',(1568,528),'#161c29');d=ImageDraw.Draw(board)
    for i,(name,scene) in enumerate(scenes):
        x=8+i*520
        d.text((x+8,15),name,font=fonts(24,True),fill='#f9edda')
        board.paste(scene.convert('RGB').resize((512,448),N),(x,57))
    board.save(OUT/'trois-assemblages.png',optimize=True)

    samples=[('Samouraï',frame('side-hero','attack',6)),('Lézard',frame('side-lizard','walk',3)),
             ('Dragon',frame('side-dragon','idle',1)),('Arbre d’automne',ART['road_cover']),
             ('Explorateur',frame('arena-hero','right_walk',2)),('Taupe',frame('arena-mole','down_idle')),
             ('Stèle',ART['cover']),('Tuile de berge',ART['floor'])]
    sheet=Image.new('RGB',(960,330),'#232b3a'); d=ImageDraw.Draw(sheet)
    for i,(title,im) in enumerate(samples):
        x=(i%4)*240;y=(i//4)*165
        d.rectangle((x+4,y+4,x+235,y+159),fill='#39465a')
        im=im.crop(im.getbbox()); k=min(4,215//im.width,115//im.height)
        im=im.resize((im.width*k,im.height*k),N)
        sheet.paste(im,(x+(240-im.width)//2,y+11+(115-im.height)//2),im)
        d.text((x+120,y+138),title,font=fonts(16),anchor='mm',fill='#f9edda')
    sheet.save(OUT/'huit-extraits.png',optimize=True)


def main():
    base=gate()
    scenes=[('Le gué des brumes',mist()),('La porte des braises',dragon(base)),
            ('Le sanctuaire d’ambre',sanctuary())]
    for (_,im),name in zip(scenes,['gue-des-brumes','porte-des-braises','sanctuaire-ambre']):
        save_scene(im,name)
    plates(scenes)
    # Play the recorded sequence of attack poses; hold the rest pose between swings.
    frames=[dragon(base,i,j).convert('RGB').resize((512,448),N) for i,j in
            [(0,0),(1,1),(2,2),(3,3),(4,4),(5,5),(6,6),(7,6),(0,0)]]
    frames[0].save(OUT/'attaque-du-dragon.webp',save_all=True,append_images=frames[1:],
                   lossless=True,duration=[400,110,110,110,110,110,110,180,500],loop=0,method=6)


if __name__ == '__main__':
    main()
