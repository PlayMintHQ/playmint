"""Bake the playable relay roof, its distant district, equipment and Library First cast."""
from pathlib import Path
from math import cos, sin, tau
from random import Random
import base64
import hashlib
import io
import json
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / 'public/assets/advanced'
W, H = 1536, 1152
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'

def label(draw, pos, text, size, color, anchor='mm'):
    draw.text(pos, text, font=ImageFont.truetype(FONT,size),fill=color,anchor=anchor,stroke_width=0)

def city():
    rng = Random(914)
    im = Image.new('RGB',(W,H),'#111b36')
    d = ImageDraw.Draw(im)
    for band in range(-1,11):
        y=band*125
        d.line((0,y+89,W,y+127),fill='#303455',width=9)
        for k in range(90):
            x=rng.randrange(W)
            d.line((x,y+90+x/40,x+rng.randrange(2,13),y+90+x/40),fill=rng.choice(['#ac607f','#4799a4','#596fa4']))
    # Windows descend from each roof toward the vanishing point in the street.
    for y in range(-55,H+80,92):
        for x in range(-65,W+95,94):
            left=x+rng.randint(-9,12); top=y+rng.randint(-8,13)
            width=rng.randint(42,82); height=rng.randint(32,67); drop=rng.randint(18,43)
            dx=round((left-W*.49)*.045)-8
            face=[(left,top+height),(left+width,top+height),(left+width+dx,top+height+drop),(left+dx,top+height+drop)]
            d.polygon(face,'#1d2840')
            d.polygon([(left+width,top),(left+width,top+height),(left+width+dx,top+height+drop),(left+width+dx,top+drop)],'#253047')
            for j in range(3,drop-1,4):
                for i in range(4,width-2,6):
                    if rng.random()<.57:
                        xx=left+i+j*dx/drop; yy=top+height+j
                        d.line((xx,yy,xx+2,yy),fill=rng.choice(['#476a81','#62779a','#c69582','#c0789b','#80a6ae']),width=1)
            roof=rng.choice(['#334158','#2c4054','#4a4662','#343a51'])
            d.rectangle((left,top,left+width,top+height),fill=roof,outline='#537084',width=2)
            d.rectangle((left+4,top+4,left+width-4,top+height-4),outline='#212f43')
            for j in range(2):
                cx=left+rng.randint(7,width-12);cy=top+rng.randint(7,height-10)
                d.rectangle((cx,cy,cx+8,cy+6),fill='#243044',outline='#627082')
            if rng.random()<.5:
                d.line((left+3,top+3,left+3,top+height-4),fill=rng.choice(['#c06094','#57a7b0']),width=2)
    # Traffic and lit facades on lower levels read through the glass and beyond the rim.
    luminous=Image.new('RGB',im.size); lights=ImageDraw.Draw(luminous)
    for i in range(145):
        bx=rng.randrange(W);by=rng.randrange(H)
        ink=rng.choice(['#f589aa','#54cdd8','#a78be2','#deb075'])
        length=rng.randrange(5,24)
        lights.line((bx,by,bx+length,by+1),fill=ink,width=2)
        if i%4==0:
            lights.line((bx,by+2,bx,by+17),fill=ink,width=2)
            lights.line((bx+3,by+3,bx+3,by+13),fill=ink)
    # Advertisements fixed to street-facing facades give the distant district
    # landmarks that are large enough to recognise through the glass bridges.
    signs=[(560,154,'NOVA','#ff5093'),(912,206,'ION','#54e2dd'),
           (635,961,'RAIL','#70d4fd'),(980,924,'K7','#ffac54')]
    for xx,yy,word,ink in signs:
        d.rounded_rectangle((xx-43,yy-15,xx+43,yy+15),4,fill='#162533')
        lights.rounded_rectangle((xx-43,yy-15,xx+43,yy+15),4,outline=ink,width=2)
        label(lights,(xx,yy),word,23,ink)
    return ImageChops.screen(ImageChops.screen(im,luminous),luminous.filter(ImageFilter.GaussianBlur(7)))

def octagon(x,y,rx,ry):
    return [(x+rx*cos(tau*(i+.5)/8),y+ry*sin(tau*(i+.5)/8)) for i in range(8)]

def deck(below):
    rng=Random(72)
    im=Image.new('RGB',(W,H),'#303e50');d=ImageDraw.Draw(im)
    # Interlocking armored panels, recessed seams, fasteners and broad service aisles.
    for row,y in enumerate(range(-30,H+1,84)):
        for x in range(-180+(row%2)*89,W,178):
            ink=rng.choice(['#344354','#354356','#3b485b','#324352','#3b4658'])
            poly=[(x+2,y+5),(x+8,y+1),(x+167,y+1),(x+175,y+10),(x+175,y+76),(x+167,y+82),(x+6,y+82),(x+2,y+77)]
            d.polygon(poly,fill=ink,outline='#222f40',width=2)
            d.line(poly[0:4],fill='#596570',width=2)
            for bx,by in [(x+11,y+9),(x+164,y+73)]:
                d.ellipse((bx-2,by-2,bx+2,by+2),fill='#192c3c')
                d.point((bx,by-1),fill='#7c8389')
            for k in range(4):
                sx,sy=x+rng.randrange(15,100),y+rng.randrange(10,65)
                d.line((sx,sy,sx+rng.randrange(5,48),sy-2),fill='#444e5c')
    for cy in [189,963]:
        # Reinforced walkable glass bridges. The quarter below is visible between mullions.
        glass=Image.blend(below.crop((0,cy-68,W,cy+69)),Image.new('RGB',(W,137),'#1c5a68'),.20)
        im.paste(glass,(0,cy-68))
        for yy in (cy-72,cy+66):
            d.rectangle((0,yy,W,yy+7),fill='#1c2936');d.line((0,yy+1,W,yy+1),fill='#90a1a1',width=2)
        for bx in range(12,W,90):
            d.line((bx,cy-65,bx-48,cy+64),fill='#263749',width=6)
            d.line((bx+2,cy-64,bx-46,cy+64),fill='#648493',width=2)
        for bx in range(26,W,160):
            d.line((bx,cy-70,bx+22,cy-70),fill='#83caca',width=3)
    for cx in [205,1330]:
        d.rectangle((cx-30,0,cx+30,H),fill='#253342')
        for yy in range(0,H,17):
            d.line((cx-24,yy,cx+21,yy+9),fill='#546273',width=3)
        for dx in [-31,32]:
            d.line((cx+dx,0,cx+dx,H),fill='#758281',width=2)
    # Painted aircraft berth with inset brass guides and flush status lamps.
    x,y=W//2,H//2
    for radius,ink,stroke in [(265,'#273648',12),(254,'#536675',5),(237,'#a59781',4),(218,'#4e6370',2)]:
        pts=octagon(x,y,radius,radius*.92);d.line(pts+[pts[0]],fill=ink,width=stroke,joint='curve')
    for i in range(72):
        t=tau*i/72;rr=206;length=11 if i%6==0 else 5
        d.line((x+cos(t)*rr,y+sin(t)*rr*.92,x+cos(t)*(rr+length),y+sin(t)*(rr+length)*.92),fill='#8b938f',width=2)
    for i in range(8):
        t=tau*i/8
        ax,ay=x+cos(t)*246,y+sin(t)*226
        d.ellipse((ax-5,ay-5,ax+5,ay+5),fill='#182e3b',outline='#768387')
        d.ellipse((ax-2,ay-2,ax+2,ay+2),fill='#a0e9d8')
    label(d,(x,y+32),'07',106,'#758588')
    label(d,(x,y+105),'D I S T R I C T',18,'#8e9da0')
    label(d,(x,y-101),'R E L A Y',24,'#c8ab88')
    for yy in [312,837]:
        d.line((x-169,yy,x-53,yy),fill='#999683',width=3);d.line((x+53,yy,x+169,yy),fill='#999683',width=3)
        for dx in [-134,-116,-98,98,116,134]:
            d.line((x+dx,yy-8,x+dx-7,yy+8),fill='#c0a376',width=3)
    for xx in [362,1174]:
        for yy in [440,710]:
            label(d,(xx,yy),'SERVICE',16,'#a2a19a')
            for dx in range(-35,36,14):
                d.line((xx+dx,yy+15,xx+dx-6,yy+25),fill='#a59b83',width=3)
    # Inset strips cast colored light across the damp service lanes.
    for yy,ink in [(264,'#5fcbc9'),(889,'#de88bb')]:
        for xx in range(50,W-40,114):
            d.rectangle((xx,yy,xx+73,yy+5),fill='#192837')
            d.line((xx+2,yy+2,xx+67,yy+2),fill=ink,width=2)
    for cy in [374,776]:
        for xx in (582,955):
            d.line((xx-30,cy-7,xx-5,cy-7,xx+2,cy,xx+27,cy),fill='#ab9878',width=2)
    # Unified night lighting, worn paint and wet reflections are rasterized offline.
    Y,X=np.mgrid[0:H,0:W];r=np.random.default_rng(16)
    a=np.asarray(im).astype(np.float32)
    wave=np.asarray(Image.fromarray(r.integers(10,245,(32,51),dtype=np.uint8)).resize((W,H),Image.Resampling.BICUBIC))/255
    a*= (.80+.20*wave + r.normal(0,.022,(H,W)))[:,:,None]
    for ax,ay,sx,sy,tint in [(485,420,260,220,[-4,39,49]),(1050,730,270,205,[56,0,45]),(690,1010,370,140,[1,24,32]),(940,150,310,170,[42,12,25])]:
        a+=np.exp(-((X-ax)/sx)**2-((Y-ay)/sy)**2)[:,:,None]*(.40+1.23*wave[:,:,None])*tint
    floor=Image.fromarray(np.uint8(np.clip(a,0,255)))
    lamps=Image.new('RGB',(W,H))
    emit=ImageDraw.Draw(lamps)
    # Paired guide lights follow the service lanes. Their broken reflections
    # on the wet metal point inward while the middle stays clear for combat.
    for side,color in [(-1,'#58e1ec'),(1,'#ff77ac')]:
        for offset in (0,376):
            xx=x+side*213;yy=343+offset
            emit.line((xx,yy,xx+side*34,yy+33,xx+side*34,yy+57),fill=color,width=5)
            for dx in (0,14,28):
                emit.line((xx-side*37+side*dx,yy,xx-side*32+side*dx,yy+5),fill='#ffd29a',width=3)
            for k in range(28):
                dist=rng.randint(3,55);sx=xx+side*rng.randrange(-12,39)
                ink=(18,61,72) if side==-1 else (75,26,53)
                emit.line((sx,yy+dist,sx+rng.randint(4,23),yy+dist),fill=ink,width=1)
        for yy in (263,889):
            for xx in range(x+side*205-51,x+side*205+52,37):
                emit.line((xx,yy,xx+24,yy),fill=color,width=4)
    for t in (tau/8,3*tau/8,5*tau/8,7*tau/8):
        ax,ay=x+cos(t)*246,y+sin(t)*226
        emit.ellipse((ax-4,ay-4,ax+4,ay+4),fill='#bdfff4')
    return ImageChops.screen(ImageChops.screen(floor,lamps),lamps.filter(ImageFilter.GaussianBlur(9)))

def machinery(fan):
    im=Image.new('RGBA',(192,192))
    d=ImageDraw.Draw(im)
    def plate(n,c,edge,width):
        pts=[(n+10,n),(191-n-10,n),(191-n,n+10),(191-n,181-n),(181-n,191-n),(n+10,191-n),(n,181-n),(n,n+10)]
        d.polygon(pts,fill=c,outline=edge,width=width)
    plate(1,'#243444','#101d2a',3);plate(6,'#526776','#b2b9ae',3);plate(13,'#364c5c','#273b4d',3)
    for x in [20,167]:
        for y in [20,167]:d.ellipse((x-3,y-3,x+3,y+3),fill='#a6afa8',outline='#263442')
    if fan:
        for radius,c in [(62,'#233440'),(58,'#809097'),(54,'#152633')]:
            d.ellipse((96-radius,94-radius,96+radius,94+radius),fill=c)
        for i in range(9):
            def at(r,t):return (96+r*cos(t),94+r*sin(t))
            a=i*tau/9
            d.polygon([at(12,a),at(49,a+.04),at(51,a+.34),at(37,a+.47),at(12,a+.30)],fill='#718793',outline='#a0a9a9')
        for radius in (24,40,52):d.ellipse((96-radius,94-radius,96+radius,94+radius),outline='#2b3c48',width=2)
        d.ellipse((83,81,109,107),fill='#576879',outline='#c0c5ae',width=2)
    else:
        for y in range(47,130,11):
            d.rectangle((35,y,125,y+7),fill='#21323e');d.line((36,y,125,y),fill='#98a6a6',width=2)
        d.rectangle((137,50,154,124),fill='#203b48',outline='#718b93')
        for y in range(58,103,7):d.rectangle((141,y,150,y+2),fill='#83dccc')
    for x,col in [(38,'#8ee1d5'),(118,'#e1a563')]:d.rounded_rectangle((x,160,x+33,164),2,fill=col)
    return im

def save_catalog(path, catalog, frames=None):
    with Image.open(path) as im:
        entry=dict(file=path.name,hash=hashlib.sha256(path.read_bytes()).hexdigest(),height=im.height,width=im.width)
    if frames:entry['frames']=frames
    if path.stem in ('rooftop-turbine','rooftop-relay'):entry['view']='top'
    catalog[path.stem]=entry

def bake():
    catalog_path=ROOT/'src/game/advanced/assets.json'
    catalog=json.loads(catalog_path.read_text())
    district=city()
    for name,im in [('deck',deck(district)),('district',district.resize((768,576),Image.Resampling.LANCZOS)),('turbine',machinery(True)),('relay',machinery(False))]:
        path=OUT/f'rooftop-{name}.webp';im.save(path,quality=91,method=6);save_catalog(path,catalog)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        page=browser.new_page();page.add_script_tag(path=str(HERE/'rooftop-cast.js'))
        frames=page.evaluate('vehicleFrames()')
        for role in ['player','drone','tank','boss','robot']:
            data=page.evaluate('kind=>bakeVehicle(kind)',role)
            img=Image.open(io.BytesIO(base64.b64decode(data.split(',')[1])))
            path=OUT/f'rooftop-{role}.webp';img.save(path,method=6,quality=93)
            save_catalog(path,catalog,frames)
        browser.close()
    catalog_path.write_text(json.dumps(catalog,indent=2,sort_keys=True)+'\n')

if __name__=='__main__':bake()
